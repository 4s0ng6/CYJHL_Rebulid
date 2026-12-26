package com.maple.bzonline;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Route verified client files and read-only APK resources to the WebView. */
public final class GameResources {
    private final File root;
    private final String enginePath, installPath, installMainPath;
    private final GameArchive archive;
    private Map<String,String> nativeIndex;
    private static final java.util.regex.Pattern VERSION_SUFFIX =
        java.util.regex.Pattern.compile("\\.([a-f0-9]{5})(?=\\.[^.]+$)");
    private volatile HotUpdateManager updates;
    GameResources(File root, GameArchive archive) throws IOException {
        this.root=root;
        this.archive=archive;
        try{
            org.json.JSONObject profile=readJSON(new FileInputStream(packaged("client/content-profile.json")));
            if(profile.getInt("schemaVersion")!=1||!"cocos2d-js".equals(profile.getString("engine")))throw new IOException("Unsupported content profile");
            org.json.JSONObject files=profile.getJSONObject("files");
            enginePath=profilePath(files,"engine","runtime");
            installPath="/assets/"+profilePath(files,"install","assets");
            installMainPath="/assets/"+profilePath(files,"installMain","assets");
        }catch(org.json.JSONException error){throw new IOException("Invalid content profile",error);}
    }
    private static org.json.JSONObject readJSON(InputStream stream)throws IOException,org.json.JSONException{
        try(InputStream input=stream;ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
            byte[] buffer=new byte[65536];int n;while((n=input.read(buffer))!=-1)bytes.write(buffer,0,n);
            return new org.json.JSONObject(bytes.toString("UTF-8"));
        }
    }
    private static String profilePath(org.json.JSONObject files,String name,String base)throws IOException,org.json.JSONException{
        org.json.JSONObject entry=files.getJSONObject(name);String value=entry.getString("path");
        if(!base.equals(entry.getString("base"))||value.isEmpty()||value.startsWith("/")||value.contains("..")||value.contains("\\")||value.contains(":")||value.contains("?")||value.contains("#")||value.indexOf('\0')>=0)throw new IOException("Invalid content path: "+name);
        return value;
    }
    public boolean isEnginePath(String path){return ("/"+enginePath).equals(path);}
    void useUpdates(HotUpdateManager value){updates=value;}
    File packaged(String logicalPath){return new File(root,logicalPath);}
    public boolean isLocalPath(String path)throws IOException{return ResourceRoutes.handles(path,enginePath);}
    private static String bare(String name) { return VERSION_SUFFIX.matcher(name).replaceAll(""); }

    File resolveClient(String path) throws IOException {
        String logical=ResourceRoutes.resolve(path,enginePath);
        if(!logical.startsWith("client/"))return null;
        return clientFile(logical);
    }
    private File clientFile(String logical) throws IOException {
        if(updates!=null)return updates.resolve(logical);
        File file=packaged(logical);
        return file.isFile()?file:null;
    }

    private String original(String path,String logical) {
        String file=archive.resolve(logical);
        if(file!=null)return file;
        String p=path.startsWith("/")?path.substring(1):path;
        if(p.endsWith(".raw"))p=p.substring(0,p.length()-4);
        if(p.contains("/native/")||p.contains("/import/")) {
            file=archive.resolve("ori/fallback-assets/"+bare(p));
            if(file!=null)return file;
        }
        if(!p.contains("/native/"))return null;
        Map<String,String> index=index();
        String name=p.substring(p.lastIndexOf('/')+1);
        file=index.get(name);
        return file!=null?file:index.get(bare(name));
    }

    private static void addNative(Map<String,String> index,String path,String target) {
        String name=path.substring(path.lastIndexOf('/')+1);
        index.putIfAbsent(name,target);
        index.putIfAbsent(bare(name),target);
    }
    private synchronized Map<String,String> index() {
        if(nativeIndex!=null)return nativeIndex;
        Map<String,String> index=new HashMap<>();
        // A bare UUID may exist in both web and fallback packs. Keep alias
        // priority and prefer the web version within each group, independent
        // of the order of the JSON table or HashMap iteration.
        java.util.List<String> names=new java.util.ArrayList<>();
        for(String name:archive.names())if(name.contains("/native/"))names.add(name);
        java.util.Collections.sort(names);
        for(boolean aliases:new boolean[]{true,false})
            for(String folder:new String[]{"ori/web/assets/","ori/fallback-assets/assets/"})
                for(String name:names)if(name.startsWith(folder)){
                    String target=archive.resolve(name);
                    if(aliases!=name.equals(target))addNative(index,name,target);
                }
        nativeIndex=index;
        return index;
    }
    InputStream open(String path) throws IOException {
        String logical=ResourceRoutes.resolve(path,enginePath);
        if(logical.startsWith("client/")) {
            File client=clientFile(logical);
            return client==null?null:new FileInputStream(client);
        }
        String name=original(path,logical);
        if(name==null)return null;
        InputStream input=archive.open(name);
        if(installPath.equals(path))return new SequenceInputStream(input,new ByteArrayInputStream("\nwindow.LocalGame.install();".getBytes(StandardCharsets.UTF_8)));
        if(installMainPath.equals(path))return new SequenceInputStream(input,new ByteArrayInputStream("\nwindow.LocalGame.installMain();".getBytes(StandardCharsets.UTF_8)));
        try {return patchImage(name,input);}
        catch(IOException | RuntimeException error){input.close();throw error;}
    }
    public static String mime(String path) {
        // These directory routes resolve to client/index.html.
        if(path.equals("/")||path.equals("/client/"))return "text/html";
        String ext=path.substring(path.lastIndexOf('.')+1).toLowerCase(java.util.Locale.ROOT);
        switch(ext){case "html":return "text/html";case "js":return "text/javascript";case "json":return "application/json";case "css":return "text/css";case "png":return "image/png";case "jpg":case "jpeg":return "image/jpeg";case "mp3":return "audio/mpeg";case "ogg":return "audio/ogg";case "ttf":return "font/ttf";default:return "application/octet-stream";}
    }

    private static final byte[] PNG={(byte)137,80,78,71,13,10,26,10};
    private static InputStream patchImage(String path,InputStream input)throws IOException {
        String name=path.toLowerCase(java.util.Locale.ROOT);
        boolean jpeg=name.endsWith(".jpg")||name.endsWith(".jpeg");
        if(!jpeg&&!name.endsWith(".png"))return input;
        byte[] header=new byte[16];
        int size=0,n;
        while(size<header.length&&(n=input.read(header,size,header.length-size))!=-1)size+=n;
        if(size==16){
            boolean png=header[12]=='I'&&header[13]=='H'&&header[14]=='D'&&header[15]=='R';
            for(int i=0;i<8;i++)png&=header[i]==0;
            if(png)System.arraycopy(PNG,0,header,0,PNG.length);
            // Only masked JPEGs need their last two bytes inspected. Keep PNGs
            // and all other resources streaming regardless of image size.
            if(jpeg&&header[0]==0&&header[1]==0&&header[2]==0){
                header[0]=(byte)255;header[1]=(byte)216;header[2]=(byte)255;
                byte[] body;
                try(InputStream rest=input){body=HotUpdateManager.readBounded(rest,16L*1024*1024);}
                int end=body.length;
                if(end>=2&&body[end-2]==0&&body[end-1]==0){body[end-2]=(byte)255;body[end-1]=(byte)217;}
                input=new ByteArrayInputStream(body);
            }
        }
        return new SequenceInputStream(new ByteArrayInputStream(header,0,size),input);
    }
}
