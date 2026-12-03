package com.maple.bzonline;

import java.io.IOException;

/** One public-path map shared by interception and packaged-file resolution. */
final class ResourceRoutes {
    private static String path(String value) throws IOException {
        String p=value.startsWith("/")?value.substring(1):value;
        if(p.endsWith(".raw"))p=p.substring(0,p.length()-4);
        if(p.contains("..")||p.contains("\\")||p.indexOf('\0')>=0)
            throw new IOException("Invalid resource path");
        return p;
    }
    private static boolean client(String p) {
        return p.equals("index.html")||p.equals("content-profile.json")
            ||p.equals("shell.css")
            ||p.equals("account-login.js")||p.equals("local-bridge.js")
            ||p.equals("local-systems.js")||p.startsWith("systems/")
            ||p.startsWith("app/")||p.startsWith("rules/");
    }
    static boolean handles(String value,String enginePath) throws IOException {
        String p=path(value);
        return p.isEmpty()||p.equals("client/")||client(p)||p.equals(enginePath)
            ||p.startsWith("assets/")||p.startsWith("src/")
            ||p.startsWith("style-mobile.")||p.startsWith("main.");
    }
    static String resolve(String value,String enginePath) throws IOException {
        String p=path(value);
        if(p.isEmpty()||p.equals("client/"))return "client/index.html";
        if(client(p))return "client/"+p;
        if(p.equals(enginePath))return "ori/runtime/"+p;
        return "ori/web/"+p;
    }
}
