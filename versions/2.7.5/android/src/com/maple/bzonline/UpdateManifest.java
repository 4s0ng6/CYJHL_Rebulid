package com.maple.bzonline;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import org.json.*;

/** Verified complete client file set, independent of WebView and player data. */
final class UpdateManifest {
    static final long MAX_FILE=16L*1024*1024, MAX_TOTAL=64L*1024*1024;
    static final int MAX_ENVELOPE=400000;
    static final class Entry {
        final String path,sha,blob;
        final long bytes,compressedBytes;
        Entry(JSONObject data)throws Exception{
            path=data.getString("path");sha=data.getString("sha256");blob=data.getString("blob");
            bytes=integer(data,"bytes",0,MAX_FILE);compressedBytes=integer(data,"compressedBytes",1,MAX_FILE+65536);
            if(!path.matches("client/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_.-]+\\.(?:js|css|html|json)")||path.contains("..")||!hex(sha)||!hex(blob))throw new IOException("更新文件路径或摘要无效");
            if(!path.matches("client/(?:app|rules|systems)/.+")&&!Arrays.asList("client/index.html","client/content-profile.json","client/server-list.json","client/shell.css","client/account-login.js","client/local-bridge.js","client/local-systems.js").contains(path))throw new IOException("更新包含不支持的客户端路径");
        }
    }
    final String id,contentID,baselineID,version;
    final long sequence,minShell;
    final SortedMap<String,Entry> files;
    final JSONObject envelope;
    private UpdateManifest(JSONObject data,JSONObject signed)throws Exception{
        if(integer(data,"protocol",1,1)!=1)throw new IOException("更新协议不支持");
        id=data.getString("clientReleaseID");contentID=data.getString("contentID");baselineID=data.getString("baselineID");version=data.getString("version");
        sequence=integer(data,"sequence",1,9007199254740991L);minShell=integer(data,"minShell",59,Integer.MAX_VALUE);
        if(!hex(id)||!hex(contentID)||!hex(baselineID)||!version.matches("[0-9]+\\.[0-9]+\\.[0-9]+"))throw new IOException("更新版本信息无效");
        JSONArray entries=data.getJSONArray("files"),identityFiles=new JSONArray();
        if(entries.length()<1||entries.length()>512)throw new IOException("更新文件数量无效");
        TreeMap<String,Entry> result=new TreeMap<>();HashSet<String> folded=new HashSet<>();String previous="";long total=0;
        for(int i=0;i<entries.length();i++){
            Entry item=new Entry(entries.getJSONObject(i));
            if(item.path.compareTo(previous)<=0||!folded.add(item.path.toLowerCase(Locale.ROOT)))throw new IOException("更新清单存在重复路径");
            previous=item.path;total+=item.bytes;result.put(item.path,item);
            identityFiles.put(new JSONArray().put(item.path).put(item.bytes).put(item.sha));
        }
        if(total>MAX_TOTAL||!result.containsKey("client/index.html")||!result.containsKey("client/content-profile.json"))throw new IOException("更新清单不完整或过大");
        String identity=new JSONArray().put("maplebz-client-v1").put(contentID).put(identityFiles).toString().replace("\\/","/");
        if(!sha(identity.getBytes(StandardCharsets.UTF_8)).equals(id))throw new IOException("客户端发布摘要无效");
        files=Collections.unmodifiableSortedMap(result);envelope=signed;
    }
    static long integer(JSONObject data,String name,long min,long max)throws Exception{
        Object raw=data.get(name);if(!(raw instanceof Number))throw new IOException("更新数值无效");
        Number number=(Number)raw;long value=number.longValue();
        if(number.doubleValue()!=value||value<min||value>max)throw new IOException("更新数值超出范围");return value;
    }
    static boolean hex(String value){return value!=null&&value.matches("[a-f0-9]{64}");}
    static String sha(byte[] bytes)throws Exception{return hexDigest(MessageDigest.getInstance("SHA-256").digest(bytes));}
    static String hexDigest(byte[] bytes){StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(Locale.ROOT,"%02x",b&255));return s.toString();}
    static String hashFile(File file)throws Exception{
        MessageDigest hash=MessageDigest.getInstance("SHA-256");try(InputStream input=new FileInputStream(file)){byte[] buffer=new byte[65536];int n;while((n=input.read(buffer))!=-1)hash.update(buffer,0,n);}return hexDigest(hash.digest());
    }
    static UpdateManifest verify(JSONObject envelope,JSONObject trust)throws Exception{
        if(envelope.toString().length()>MAX_ENVELOPE||envelope.getInt("format")!=1||!"RSA-SHA256".equals(trust.getString("algorithm"))||!envelope.getString("keyID").equals(trust.getString("keyID")))throw new IOException("更新签名信息无效");
        byte[] der=Base64.getDecoder().decode(trust.getString("publicKey"));
        if(!sha(der).equals(trust.getString("keyID")))throw new IOException("更新公钥无效");
        PublicKey key=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(der));
        if(((java.security.interfaces.RSAPublicKey)key).getModulus().bitLength()<3072)throw new IOException("更新公钥长度不足");
        byte[] payload=Base64.getDecoder().decode(envelope.getString("payload"));
        if(!Base64.getEncoder().encodeToString(payload).equals(envelope.getString("payload")))throw new IOException("更新编码无效");
        Signature verifier=Signature.getInstance("SHA256withRSA");verifier.initVerify(key);verifier.update(payload);
        if(!verifier.verify(Base64.getDecoder().decode(envelope.getString("signature"))))throw new IOException("更新签名校验失败");
        return new UpdateManifest(new JSONObject(new String(payload,StandardCharsets.UTF_8)),envelope);
    }
    String identity()throws JSONException{return new JSONObject().put("contentID",contentID).put("clientReleaseID",id).toString();}
}
