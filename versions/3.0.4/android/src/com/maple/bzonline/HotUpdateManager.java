package com.maple.bzonline;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.GZIPInputStream;
import org.json.*;

/** One complete snapshot per WebView. Never modifies the APK baseline or saves. */
final class HotUpdateManager {
    interface BaseFiles { File get(String logicalPath); }
    interface Progress { void show(String message); }
    interface Space { long available(); }
    private final File root;
    private final UpdateManifest baseline;
    private final JSONObject trust;
    private final BaseFiles baseFiles;
    private final UpdateTransport transport;
    private final Progress progress;
    private final Space space;
    private final int shell;
    private JSONObject state;
    private UpdateManifest selected;
    private Map<String,File> selectedFiles=Collections.emptyMap();

    HotUpdateManager(File root,JSONObject bootstrap,int shell,BaseFiles baseFiles,UpdateTransport transport,Progress progress)throws Exception{
        this(root,bootstrap,shell,baseFiles,transport,progress,root::getUsableSpace);
    }
    HotUpdateManager(File root,JSONObject bootstrap,int shell,BaseFiles baseFiles,UpdateTransport transport,Progress progress,Space space)throws Exception{
        this.root=root;this.trust=bootstrap.getJSONObject("trust");this.baseline=UpdateManifest.verify(bootstrap.getJSONObject("manifest"),trust);
        this.shell=shell;this.baseFiles=baseFiles;this.transport=transport;this.progress=progress;this.space=space;
        if(baseline.minShell>shell)throw new IOException("安装包与原生壳版本不匹配");
        if(!root.isDirectory()&&!root.mkdirs())throw new IOException("无法创建更新目录");
        // Persist the embedded manifest before any trial. A later APK may carry
        // a different client snapshot while sharing the same original baseline.
        atomic(manifestFile(baseline.id),baseline.envelope.toString().getBytes(StandardCharsets.UTF_8));
        File record=new File(root,"state.json");
        state=record.isFile()?read(record):new JSONObject().put("confirmed",baseline.id).put("highest",baseline.sequence).put("highestID",baseline.id).put("baseline",baseline.baselineID);
        if(!baseline.baselineID.equals(state.getString("baseline"))||!UpdateManifest.hex(state.getString("confirmed")))throw new IOException("本地更新记录损坏，请重新安装客户端");
        UpdateManifest.integer(state,"highest",1,9007199254740991L);
        if(!UpdateManifest.hex(state.getString("highestID")))throw new IOException("本地更新序号记录损坏");
        if(baseline.sequence>state.getLong("highest")){
            state.put("highest",baseline.sequence).put("highestID",baseline.id);saveState();
        }
        if(state.has("trial")){state.put("failed",state.getString("trial"));state.remove("trial");saveState();}
    }
    static byte[] readBounded(InputStream input,long limit)throws IOException{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[16384];int n;
        while((n=input.read(buffer))!=-1){if(bytes.size()+n>limit)throw new IOException("更新响应过大");bytes.write(buffer,0,n);}return bytes.toByteArray();
    }
    private static JSONObject read(File file)throws Exception{
        try(InputStream input=new FileInputStream(file)){return new JSONObject(new String(readBounded(input,UpdateManifest.MAX_ENVELOPE),StandardCharsets.UTF_8));}
    }
    private static void atomic(File file,byte[] bytes)throws Exception{
        File parent=file.getParentFile();if(!parent.isDirectory()&&!parent.mkdirs())throw new IOException("无法创建更新文件夹");
        File temp=new File(parent,file.getName()+".tmp");
        try(FileOutputStream output=new FileOutputStream(temp)){output.write(bytes);output.getFD().sync();}
        Files.move(temp.toPath(),file.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    }
    private void saveState()throws Exception{atomic(new File(root,"state.json"),state.toString().getBytes(StandardCharsets.UTF_8));}
    private File object(String hash){return new File(root,"objects/"+hash);}
    private File manifestFile(String id)throws IOException{if(!UpdateManifest.hex(id))throw new IOException("更新快照编号无效");return new File(root,"releases/"+id+".json");}
    private UpdateManifest load(String id)throws Exception{
        UpdateManifest value=id.equals(baseline.id)?baseline:UpdateManifest.verify(read(manifestFile(id)),trust);
        if(!value.id.equals(id)||!value.baselineID.equals(baseline.baselineID)||value.minShell<baseline.minShell||value.minShell>shell)throw new IOException("本地更新快照不匹配");return value;
    }
    private File candidate(UpdateManifest.Entry entry){
        File cached=object(entry.sha);if(cached.isFile())return cached;
        UpdateManifest.Entry original=baseline.files.get(entry.path);
        if(original!=null&&entry.sha.equals(original.sha))return baseFiles.get(entry.path);
        return object(entry.sha);
    }
    private boolean valid(File file,UpdateManifest.Entry entry)throws Exception{return file!=null&&file.isFile()&&file.length()==entry.bytes&&UpdateManifest.hashFile(file).equals(entry.sha);}
    private Map<String,File> verifyFiles(UpdateManifest manifest)throws Exception{
        Map<String,File> result=new HashMap<>();
        for(UpdateManifest.Entry entry:manifest.files.values()){
            File file=candidate(entry);if(!valid(file,entry))throw new IOException("客户端文件校验失败："+entry.path);result.put(entry.path,file);
        }
        return Collections.unmodifiableMap(result);
    }
    private void download(UpdateManifest.Entry entry)throws Exception{
        File part=new File(root,"downloads/"+entry.blob+".part");
        if(!part.getParentFile().isDirectory()&&!part.getParentFile().mkdirs())throw new IOException("无法准备下载目录");
        if(part.length()>entry.compressedBytes)Files.delete(part.toPath());
        long offset=part.isFile()?part.length():0;
        if(offset<entry.compressedBytes){
            try(UpdateTransport.Reply reply=transport.get("/updates/objects/"+entry.blob+".gz",offset)){
                if(reply.status==200)offset=0;
                else if(reply.status!=206||!Objects.equals(reply.range,"bytes "+offset+"-"+(entry.compressedBytes-1)+"/"+entry.compressedBytes))throw new IOException("更新续传范围不匹配");
                if(reply.length>=0&&reply.length!=entry.compressedBytes-offset)throw new IOException("更新下载长度不匹配");
                try(FileOutputStream output=new FileOutputStream(part,offset>0)){
                    byte[] buffer=new byte[65536];int n;long received=offset;
                    while((n=reply.body.read(buffer))!=-1){received+=n;if(received>entry.compressedBytes)throw new IOException("更新下载超出清单大小");output.write(buffer,0,n);}
                    output.getFD().sync();if(received!=entry.compressedBytes)throw new IOException("更新下载中断，可重试续传");
                }
            }
        }
        if(!UpdateManifest.hashFile(part).equals(entry.blob)){Files.deleteIfExists(part.toPath());throw new IOException("更新压缩文件校验失败");}
        File target=object(entry.sha),temp=new File(root,"objects/"+entry.sha+".tmp");
        if(!temp.getParentFile().isDirectory()&&!temp.getParentFile().mkdirs())throw new IOException("无法准备更新目录");
        try{
            try(InputStream input=new GZIPInputStream(new FileInputStream(part));FileOutputStream output=new FileOutputStream(temp)){
                long total=0;byte[] buffer=new byte[65536];int n;
                while((n=input.read(buffer))!=-1){total+=n;if(total>entry.bytes)throw new IOException("更新解压超出清单大小");output.write(buffer,0,n);}
                output.getFD().sync();if(total!=entry.bytes)throw new IOException("更新解压不完整");
            }
            if(!valid(temp,entry))throw new IOException("更新文件摘要不匹配");
            Files.move(temp.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }finally{Files.deleteIfExists(temp.toPath());}
        Files.deleteIfExists(part.toPath());
    }
    synchronized void prepare(boolean retry)throws Exception{
        progress.show("正在检查游戏更新…");
        String confirmed=state.getString("confirmed");UpdateManifest current=load(confirmed);
        String query="/api/update?protocol=1&shell="+shell+"&baseline="+baseline.baselineID+"&release="+current.id+"&content="+current.contentID;
        JSONObject answer;
        try(UpdateTransport.Reply reply=transport.get(query,0)){
            if(reply.status!=200)throw new IOException("更新协商响应无效");
            answer=new JSONObject(new String(readBounded(reply.body,UpdateManifest.MAX_ENVELOPE),StandardCharsets.UTF_8));
        }
        String status=answer.getString("status");
        if(!status.equals("current")&&!status.equals("update"))throw new IOException(status.equals("apk-required")?"本次更新需要安装新版客户端":"服务端暂未提供配套更新，请稍后重试");
        UpdateManifest target=UpdateManifest.verify(answer.getJSONObject("manifest"),trust);
        if(target.minShell<baseline.minShell)throw new IOException("服务端使用了更早的客户端基线，请联系管理员");
        if(!target.baselineID.equals(baseline.baselineID)||target.minShell>shell)throw new IOException("本次更新需要安装新版客户端");
        if(target.sequence<state.getLong("highest"))throw new IOException("服务端更新序号已回退，请联系管理员");
        if(target.sequence==state.getLong("highest")&&!target.id.equals(state.getString("highestID")))throw new IOException("同一更新序号对应了不同内容，请联系管理员");
        if(target.id.equals(state.optString("failed"))&&!retry)throw new IOException("上次更新未能启动，已保留此前资源。点击重试可重新检查");
        long needed=20L*1024*1024;Map<String,UpdateManifest.Entry> missing=new LinkedHashMap<>();
        for(UpdateManifest.Entry entry:target.files.values())if(!valid(candidate(entry),entry)&&!missing.containsKey(entry.sha)){missing.put(entry.sha,entry);needed+=entry.bytes+entry.compressedBytes;}
        if(!missing.isEmpty()&&space.available()<needed)throw new IOException("更新空间不足，请至少预留 "+(needed/1048576+1)+" MB 空间");
        int done=0;for(UpdateManifest.Entry entry:missing.values()){progress.show("正在更新游戏文件… "+(++done)+"/"+missing.size());download(entry);}
        Map<String,File> ready=verifyFiles(target);
        atomic(manifestFile(target.id),target.envelope.toString().getBytes(StandardCharsets.UTF_8));
        state.put("highest",target.sequence).put("highestID",target.id);state.remove("failed");
        if(!target.id.equals(confirmed))state.put("trial",target.id);
        saveState();selected=target;selectedFiles=ready;progress.show("正在启动游戏…");
    }
    synchronized String identity()throws Exception{if(selected==null)throw new IOException("更新尚未准备完成");return selected.identity();}
    synchronized File resolve(String logical){return selectedFiles.get(logical);}
    synchronized boolean confirm(String contentID,String clientReleaseID)throws Exception{
        if(selected==null||!selected.id.equals(clientReleaseID)||!selected.contentID.equals(contentID))return false;
        if(!selected.id.equals(state.getString("confirmed")))state.put("previous",state.getString("confirmed"));
        state.put("confirmed",selected.id);state.remove("trial");state.remove("failed");saveState();
        // The committed pointer is durable; cache collection must not undo it.
        try{prune();}catch(Exception ignored){}return true;
    }
    private void prune()throws Exception{
        Set<String> releases=new HashSet<>(),objects=new HashSet<>();releases.add(state.getString("confirmed"));
        if(state.has("previous"))releases.add(state.getString("previous"));
        for(String id:releases)for(UpdateManifest.Entry entry:load(id).files.values())objects.add(entry.sha);
        for(String folder:Arrays.asList("objects","releases","downloads")){
            File[] entries=new File(root,folder).listFiles();if(entries==null)continue;
            for(File file:entries){String name=file.getName();boolean remove=false;
                if(folder.equals("objects")&&UpdateManifest.hex(name))remove=!objects.contains(name);
                if(folder.equals("releases")&&name.matches("[a-f0-9]{64}\\.json"))remove=!releases.contains(name.substring(0,64));
                if(folder.equals("downloads")&&name.matches("[a-f0-9]{64}\\.part"))remove=true;
                if(remove&&file.isFile())Files.deleteIfExists(file.toPath());
            }
        }
    }
    synchronized void failedStartup()throws Exception{
        if(selected!=null&&state.has("trial")){state.put("failed",selected.id);state.remove("trial");saveState();}
        selected=null;selectedFiles=Collections.emptyMap();
    }
}
