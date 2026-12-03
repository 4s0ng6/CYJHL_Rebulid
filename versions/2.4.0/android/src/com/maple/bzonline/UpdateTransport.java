package com.maple.bzonline;

import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;

interface UpdateTransport {
    final class Reply implements AutoCloseable {
        final int status;final long length;final String range;final InputStream body;final Runnable disconnect;
        Reply(int status,long length,String range,InputStream body,Runnable disconnect){this.status=status;this.length=length;this.range=range;this.body=body;this.disconnect=disconnect;}
        public void close()throws IOException{try{body.close();}finally{disconnect.run();}}
    }
    Reply get(String path,long offset)throws Exception;
    final class HTTPS implements UpdateTransport {
        private final String origin;
        HTTPS(String value)throws Exception{
            URL parsed=new URL(value);
            if(!"https".equals(parsed.getProtocol())||parsed.getUserInfo()!=null||parsed.getQuery()!=null||parsed.getRef()!=null||!parsed.getPath().isEmpty())throw new IOException("更新服务地址无效");origin=value;
        }
        public Reply get(String path,long offset)throws Exception{
            if(!(path.startsWith("/api/update?")||path.matches("/updates/objects/[a-f0-9]{64}\\.gz")))throw new IOException("更新下载路径无效");
            final HttpsURLConnection connection=(HttpsURLConnection)new URL(origin+path).openConnection();
            try{
                connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(10000);connection.setReadTimeout(15000);
                connection.setRequestProperty("Accept-Encoding","identity");connection.setRequestProperty("Cache-Control","no-cache");
                if(offset>0)connection.setRequestProperty("Range","bytes="+offset+"-");
                int status=connection.getResponseCode();
                if(status!=200&&status!=206)throw new IOException("更新连接失败（"+status+"），请稍后重试");
                String encoding=connection.getContentEncoding();
                if(encoding!=null&&!encoding.equalsIgnoreCase("identity"))throw new IOException("更新下载编码不匹配");
                return new Reply(status,connection.getContentLengthLong(),connection.getHeaderField("Content-Range"),connection.getInputStream(),connection::disconnect);
            }catch(Exception error){connection.disconnect();throw error;}
        }
    }
}
