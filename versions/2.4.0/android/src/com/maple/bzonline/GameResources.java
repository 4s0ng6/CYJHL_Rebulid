package com.maple.bzonline;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Read-only local resource mapping, equivalent to the 0.5.1 asset server. */
public final class GameResources {
    private final File root;
    private final String enginePath, installPath, installMainPath;
    private Map<String,File> nativeIndex;
    private final Map<String,String> aliases=new HashMap<>();
    private volatile HotUpdateManager updates;
    public GameResources(File root) throws IOException {
        this.root=root;
        try{
            org.json.JSONObject data=readJSON(new File(root,"resource-aliases.json"));
            java.util.Iterator<String> keys=data.keys();while(keys.hasNext()){String key=keys.next();aliases.put(key,data.getString(key));}
        }catch(org.json.JSONException error){throw new IOException("Invalid resource aliases",error);}
        try{
            org.json.JSONObject profile=readJSON(resource("client/content-profile.json"));
            if(profile.getInt("schemaVersion")!=1||!"cocos2d-js".equals(profile.getString("engine")))throw new IOException("Unsupported content profile");
            org.json.JSONObject files=profile.getJSONObject("files");
            enginePath=profilePath(files,"engine","runtime");
            installPath="/assets/"+profilePath(files,"install","assets");
            installMainPath="/assets/"+profilePath(files,"installMain","assets");
        }catch(org.json.JSONException error){throw new IOException("Invalid content profile",error);}
    }
    private static org.json.JSONObject readJSON(File file)throws IOException,org.json.JSONException{
        try(InputStream input=new FileInputStream(file);ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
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
    File packaged(String logicalPath){return resource(logicalPath);}
    public boolean isLocalPath(String path)throws IOException{return ResourceRoutes.handles(path,enginePath);}
    private File resource(String path){String alias=aliases.get(path);return new File(root,alias==null?path:alias);}
    public synchronized void finishPreparation(){nativeIndex=null;}
    private String bare(String name) { return name.replaceAll("\\.([a-f0-9]{5})(?=\\.[^.]+$)", ""); }
    public File resolve(String value) throws IOException {
        String p=value.startsWith("/")?value.substring(1):value;
        if(p.endsWith(".raw"))p=p.substring(0,p.length()-4);
        if(p.contains("..")||p.contains("\\")||p.indexOf('\0')>=0)throw new IOException("Invalid resource path");
        String logical=ResourceRoutes.resolve(value,enginePath);
        if(updates!=null&&logical.startsWith("client/"))return updates.resolve(logical);
        File file=resource(logical);
        if(file.isFile())return file;
        if(p.contains("/native/")||p.contains("/import/")) {
            file=resource("ori/fallback-assets/"+bare(p));if(file.isFile())return file;
        }
        if(p.contains("/native/")) {
            Map<String,File> index=index();String name=new File(p).getName();file=index.get(name);
            if(file==null)file=index.get(bare(name));if(file!=null)return file;
        }
        return null;
    }
    private synchronized Map<String,File> index() {
        if(nativeIndex!=null)return nativeIndex;
        nativeIndex=new HashMap<>();
        for(Map.Entry<String,String> alias:aliases.entrySet())if(alias.getKey().contains("/native/")){
            File file=resource(alias.getKey());String name=new File(alias.getKey()).getName();
            if(!nativeIndex.containsKey(name))nativeIndex.put(name,file);if(!nativeIndex.containsKey(bare(name)))nativeIndex.put(bare(name),file);
        }
        for(String folder:new String[]{"ori/web/assets","ori/fallback-assets/assets"}) {
            File[] bundles=new File(root,folder).listFiles();if(bundles==null)continue;
            java.util.Arrays.sort(bundles);
            for(File bundle:bundles){File[] shards=new File(bundle,"native").listFiles();if(shards==null)continue;
                java.util.Arrays.sort(shards);
                for(File shard:shards){File[] files=shard.listFiles();if(files==null)continue;java.util.Arrays.sort(files);
                    for(File file:files)if(file.isFile()){String name=file.getName();if(!nativeIndex.containsKey(name))nativeIndex.put(name,file);if(!nativeIndex.containsKey(bare(name)))nativeIndex.put(bare(name),file);}
                }
            }
        }
        return nativeIndex;
    }
    public InputStream open(File file, String path) throws IOException {
        InputStream input=new PatchedImage(file);
        if(installPath.equals(path))return new SequenceInputStream(input,new ByteArrayInputStream("\nwindow.LocalGame.install();".getBytes(StandardCharsets.UTF_8)));
        if(installMainPath.equals(path))return new SequenceInputStream(input,new ByteArrayInputStream("\nwindow.LocalGame.installMain();".getBytes(StandardCharsets.UTF_8)));
        return input;
    }
    public static String mime(String path) {
        // These directory routes resolve to client/index.html.
        if(path.equals("/")||path.equals("/client/"))return "text/html";
        String ext=path.substring(path.lastIndexOf('.')+1).toLowerCase(java.util.Locale.ROOT);
        switch(ext){case "html":return "text/html";case "js":return "text/javascript";case "json":return "application/json";case "css":return "text/css";case "png":return "image/png";case "jpg":case "jpeg":return "image/jpeg";case "mp3":return "audio/mpeg";case "ogg":return "audio/ogg";case "ttf":return "font/ttf";default:return "application/octet-stream";}
    }
    private static final class PatchedImage extends FilterInputStream {
        private final long size; private long position;
        private boolean png,jpg,tail;
        private static final byte[] PNG={(byte)137,80,78,71,13,10,26,10};
        PatchedImage(File file)throws IOException {super(new FileInputStream(file));size=file.length();
            String name=file.getName().toLowerCase(java.util.Locale.ROOT);
            if(name.endsWith(".png")||name.endsWith(".jpg")||name.endsWith(".jpeg"))try(RandomAccessFile source=new RandomAccessFile(file,"r")){
                byte[] h=new byte[16];if(size>=16){source.readFully(h);png=size>16&&new String(h,12,4,StandardCharsets.US_ASCII).equals("IHDR");for(int i=0;i<8;i++)png&=h[i]==0;
                    jpg=(name.endsWith(".jpg")||name.endsWith(".jpeg"))&&h[0]==0&&h[1]==0&&h[2]==0;
                    if(jpg){source.seek(size-2);tail=source.read()==0&&source.read()==0;}
                }
            }
        }
        private int patch(int value,long at){if(png&&at<8)return PNG[(int)at]&255;if(jpg&&at<3)return at==1?216:255;if(tail&&at>=size-2)return at==size-2?255:217;return value;}
        @Override public int read()throws IOException{int value=in.read();return value<0?value:patch(value,position++);}
        @Override public int read(byte[] bytes,int offset,int length)throws IOException{
            int n=in.read(bytes,offset,length);if(n<=0)return n;
            long start=position;position+=n;
            int prefix=png?8:jpg?3:0;
            for(long at=start;at<Math.min(position,prefix);at++)bytes[offset+(int)(at-start)]=(byte)patch(bytes[offset+(int)(at-start)]&255,at);
            if(tail)for(long at=Math.max(start,size-2);at<position;at++)bytes[offset+(int)(at-start)]=(byte)patch(bytes[offset+(int)(at-start)]&255,at);
            return n;
        }
    }
}
