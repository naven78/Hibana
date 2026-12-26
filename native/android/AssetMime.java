package com.kanadojo.weboffline;

import java.util.Locale;

/** Central MIME mapping used by the activity and OCR WebViews. */
final class AssetMime {
    static String forPath(String path) {
        String p=path.toLowerCase(Locale.ROOT);
        if(p.endsWith(".html")||p.endsWith(".htm"))return "text/html";
        if(p.endsWith(".mjs")||p.endsWith(".js"))return "application/javascript";
        if(p.endsWith(".css"))return "text/css";
        if(p.endsWith(".json")||p.endsWith(".map"))return "application/json";
        if(p.endsWith(".wasm"))return "application/wasm";
        if(p.endsWith(".mp3"))return "audio/mpeg";
        if(p.endsWith(".ogg"))return "audio/ogg";
        if(p.endsWith(".wav"))return "audio/wav";
        if(p.endsWith(".png"))return "image/png";
        if(p.endsWith(".jpg")||p.endsWith(".jpeg"))return "image/jpeg";
        if(p.endsWith(".webp"))return "image/webp";
        if(p.endsWith(".svg"))return "image/svg+xml";
        if(p.endsWith(".ico"))return "image/x-icon";
        if(p.endsWith(".woff2"))return "font/woff2";
        if(p.endsWith(".woff"))return "font/woff";
        if(p.endsWith(".txt"))return "text/plain";
        if(p.endsWith(".xml"))return "application/xml";
        return "application/octet-stream";
    }
    static String encoding(String mime) {
        return mime.startsWith("text/")||mime.equals("application/javascript")||mime.equals("application/json")||mime.equals("application/xml")||mime.equals("image/svg+xml")?"UTF-8":null;
    }
}
