package com.maple.bzoffline;

import android.content.Context;
import java.io.*;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.zip.*;
import org.json.JSONObject;

/** Materialize all manifest paths before either the server or Cocos can start. */
final class LocalResources {
    interface Progress { void update(String message); }

    static String readText(InputStream input) throws IOException {
        ByteArrayOutputStream text=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int n;
        while((n=input.read(buffer))!=-1)text.write(buffer,0,n);return text.toString("UTF-8");
    }

    private static File inside(File root,String name) throws IOException {
        File file=new File(root,name);
        if(name.length()==0||!file.getCanonicalPath().startsWith(root.getCanonicalPath()+File.separator))
            throw new IOException("内置资源路径无效");
        return file;
    }

    private static void removeCache(File file,File ownedRoot) throws Exception {
        // Cache aliases may be hardlinks. Unlink them without touching any save.
        if(android.system.OsConstants.S_ISLNK(android.system.Os.lstat(file.getAbsolutePath()).st_mode)){
            if(!file.delete())throw new IOException("无法清理旧资源链接");return;
        }
        String path=file.getCanonicalPath(),root=ownedRoot.getCanonicalPath();
        if(!path.equals(root)&&!path.startsWith(root+File.separator))throw new IOException("旧资源缓存路径无效");
        if(file.isDirectory()){
            File[] children=file.listFiles();if(children==null)throw new IOException("无法读取旧资源缓存");
            for(File child:children)removeCache(child,ownedRoot);
        }
        if(!file.delete())throw new IOException("无法清理旧资源缓存");
    }

    private static void cleanPrevious(Context context,File current,Progress progress) throws Exception {
        File home=context.getFilesDir().getCanonicalFile();File[] children=home.listFiles();
        if(children==null)throw new IOException("无法读取应用资源目录");
        for(File child:children){
            if(!child.getName().matches("runtime-[a-f0-9]{12}")||child.getCanonicalFile().equals(current.getCanonicalFile()))continue;
            if(!child.getCanonicalPath().startsWith(home.getCanonicalPath()+File.separator))throw new IOException("旧资源缓存越界");
            progress.update("正在清理旧版资源缓存…\n账号与存档继续保留");removeCache(child,child);
        }
    }

    static File prepare(Context context,Progress progress) throws Exception {
        JSONObject info;
        try(InputStream input=context.getAssets().open("offline-package.json")){info=new JSONObject(readText(input));}
        String expected=info.getString("sha256");
        File runtime=new File(context.getFilesDir(),"runtime-"+expected.substring(0,12));
        File marker=new File(runtime,".complete");
        if(marker.isFile())try(InputStream in=new FileInputStream(marker)){
            if(expected.equals(readText(in)) && new File(runtime,"ori/packed/assets.bin").length()==info.getJSONObject("assetPack").getLong("storedBytes")){
                cleanPrevious(context,runtime,progress);return runtime;
            }
        }
        if(context.getFilesDir().getUsableSpace()<info.getLong("uncompressedBytes")+150000000L)
            throw new IOException("剩余空间不足，请至少预留 "+(info.getLong("uncompressedBytes")/1048576+150)+" MB 可用空间。");
        runtime.mkdirs();int count=0;MessageDigest digest=MessageDigest.getInstance("SHA-256");
        progress.update("首次启动，正在安装内置资源\n完成校验后启动本地服务，全程无需联网");
        try(InputStream asset=new BufferedInputStream(context.getAssets().open("game.zip"),262144);
            java.security.DigestInputStream checked=new java.security.DigestInputStream(asset,digest);
            ZipInputStream zip=new ZipInputStream(checked)){
            ZipEntry entry;byte[] buffer=new byte[131072];
            while((entry=zip.getNextEntry())!=null){
                File file=inside(runtime,entry.getName());
                if(entry.isDirectory()){file.mkdirs();continue;}
                file.getParentFile().mkdirs();
                long written=0;
                try(OutputStream output=new BufferedOutputStream(new FileOutputStream(file),32768)){
                    int n;while((n=zip.read(buffer))!=-1){
                        output.write(buffer,0,n);
                        written+=n;
                        if(entry.getSize()>0 && written>=16777216 && written%16777216<n)
                            progress.update("正在安装离线资源 "+written/1048576+" / "+entry.getSize()/1048576+" MB");
                    }
                }
                zip.closeEntry();
                if(++count%400==0)progress.update("正在展开内置资源 "+Math.min(99,count*100/info.getInt("files"))+"%\n无需联网，请稍候");
            }
            while(checked.read(buffer)!=-1){}
        }
        StringBuilder actual=new StringBuilder();for(byte b:digest.digest())actual.append(String.format("%02x",b&255));
        if(!expected.equals(actual.toString())||count!=info.getInt("files"))throw new IOException("内置资源校验失败，请重新安装完整 APK。");
        JSONObject aliases;
        try(InputStream input=new FileInputStream(new File(runtime,"resource-aliases.json"))){aliases=new JSONObject(readText(input));}
        Iterator<String> names=aliases.keys();int restored=0;
        while(names.hasNext()){
            String name=names.next();File source=inside(runtime,aliases.getString(name)),target=inside(runtime,name);
            if(!source.isFile()||source.equals(target))throw new IOException("内置资源映射无效");
            target.getParentFile().mkdirs();if(target.exists()&&!target.delete())throw new IOException("无法还原本地资源："+name);
            try{android.system.Os.link(source.getAbsolutePath(),target.getAbsolutePath());}
            catch(android.system.ErrnoException unsupported){
                try(InputStream input=new FileInputStream(source);OutputStream output=new FileOutputStream(target)){
                    byte[] buffer=new byte[131072];int n;while((n=input.read(buffer))!=-1)output.write(buffer,0,n);
                }
            }
            if(!target.isFile()||target.length()!=source.length())throw new IOException("本地资源还原不完整："+name);
            if(++restored%400==0)progress.update("正在还原全部本地资源 "+Math.min(99,restored*100/Math.max(1,aliases.length()))+"%\n完成后进入离线江湖");
        }
        if(count+restored!=info.getInt("logicalFiles"))throw new IOException("本地资源数量不完整");
        File temporary=new File(runtime,".complete.tmp");
        try(FileOutputStream output=new FileOutputStream(temporary)){output.write(expected.getBytes("UTF-8"));output.getFD().sync();}
        if(marker.exists()&&!marker.delete())throw new IOException("无法更新资源校验标记");
        if(!temporary.renameTo(marker))throw new IOException("无法完成资源安装");
        cleanPrevious(context,runtime,progress);
        return runtime;
    }
}
