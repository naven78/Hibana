package com.kanadojo.weboffline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import java.io.ByteArrayOutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import android.util.Base64;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONArray;
import org.json.JSONObject;

final class OverlayAssets extends android.content.ContextWrapper{
  OverlayAssets(android.content.Context context){super(context.getApplicationContext());}
  private static final String HOST="appassets.androidplatform.net";
  private JSONObject routeRedirects;
  private volatile SQLiteDatabase dictionaries;
  void close(){if(dictionaries!=null)dictionaries.close();}
    WebResourceResponse serve(Uri url, Map<String, String> headers) {
        String path = url.getPath();
        if (path == null || path.contains("..") || path.contains("\\") || !path.startsWith("/"))
            return error(404, "Not Found");
        if ("/api/vietnamese-dictionary".equals(path) || "/api/mobile-dictionaries".equals(path)) {
            try {
                JSONArray groups = new JSONArray(lookup(url));
                if (path.endsWith("mobile-dictionaries")) {
                    JSONArray extra = new JSONArray();
                    for (int i = 1; i < groups.length(); i++) extra.put(groups.get(i));
                    return response("application/json", extra.toString());
                }
                return response("application/json", groups.length() == 0
                    ? "{\"title\":\"Mazii (Vietnamese)\",\"entries\":[]}" : groups.getJSONObject(0).toString());
            } catch (Exception e) { return error(500, "Dictionary unavailable"); }
        }
        if(path.startsWith("/api/frame/")){
          byte[] png=ScanService.take(path.substring(11));
          if(png==null)return error(404,"Gone");
          return new WebResourceResponse("image/png",null,200,"OK",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(png));
        }
        if ("/api/facts".equals(path)) return asset("site/facts.json", "application/json");
        if ("/overlay.html".equals(path)) return asset("site/public/overlay.html", AssetMime.forPath(path));
        if ("/mobile-bridge.js".equals(path)) return asset("mobile-bridge.js", "application/javascript");
        if (path.startsWith("/_next/static/")) return asset("site/static/" + path.substring(14), mime(path));
        if (path.startsWith("/api/")) return response("application/json", "{\"error\":\"Unavailable offline\"}");
        if (path.matches(".*/[^/]+\\.[^/]+$")) return asset("site/public" + path, mime(path));
        String header = header(headers, "RSC");
        String segment = header(headers, "Next-Router-Segment-Prefetch");
        if (segment != null) return error(404, "Not Found");
        String locale = "en";
        if (path.equals("/es") || path.startsWith("/es/")) { locale = "es"; path = path.substring(3); }
        else if (path.equals("/en") || path.startsWith("/en/")) path = path.substring(3);
        else {
            String cookies = CookieManager.getInstance().getCookie(url.toString());
            if (cookies != null && cookies.contains("NEXT_LOCALE=es")) locale = "es";
        }
        if (path.isEmpty()) path = "/";
        if (routeRedirects != null) path = routeRedirects.optString(path, path);
        if (!path.endsWith("/")) path += "/";
        String route = "site/routes/" + locale + path;
        if ("1".equals(header)) {
            WebResourceResponse flight = asset(route + "index.rsc", "text/x-component");
            if (flight.getStatusCode() == 200) return flight;
        }
        return asset(route + "index.html", "text/html");
    }

    private String header(Map<String, String> headers, String name) {
        for (Map.Entry<String,String> entry : headers.entrySet()) if (name.equalsIgnoreCase(entry.getKey())) return entry.getValue();
        return null;
    }

    WebResourceResponse asset(String asset, String mime) {
        try { return new WebResourceResponse(mime, AssetMime.encoding(mime), getAssets().open(asset)); }
        catch (IOException e) { return error(404, "Not Found"); }
    }

    private String mime(String path) {return AssetMime.forPath(path);}

    private byte[] readBounded(InputStream input, int limit) throws IOException {
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (in == null) return new byte[0];
            byte[] chunk = new byte[16384];
            int size;
            while ((size = in.read(chunk)) != -1) {
                if (out.size() + size > limit) throw new IOException("Response too large");
                out.write(chunk, 0, size);
            }
            return out.toByteArray();
        }
    }

    boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    WebResourceResponse response(String mime, String body) {
        return new WebResourceResponse(mime, "UTF-8", new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    WebResourceResponse error(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private SQLiteDatabase database() throws IOException {
        SQLiteDatabase existing = dictionaries;
        if (existing != null) return existing;
        synchronized (this) {
            if (dictionaries != null) return dictionaries;
            File file = new File(getFilesDir(), "dictionaries-v2.sqlite");
            if (!file.isFile()) {
                File staging = new File(getFilesDir(), "dictionaries-v2.tmp");
                try (InputStream input = getAssets().open("dictionaries.sqlite");
                     FileOutputStream output = new FileOutputStream(staging)) {
                    byte[] buffer = new byte[128 * 1024];
                    int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    output.getFD().sync();
                } catch (IOException e) {
                    staging.delete();
                    throw e;
                }
                if (!staging.renameTo(file)) {
                    staging.delete();
                    throw new IOException("Could not store offline dictionary");
                }
            }
            dictionaries = SQLiteDatabase.openDatabase(file.getPath(), null, SQLiteDatabase.OPEN_READONLY);
            return dictionaries;
        }
    }

    private String lookup(Uri uri) throws Exception {
        String term = uri.getQueryParameter("term");
        String kana = uri.getQueryParameter("kana");
        String reading = uri.getQueryParameter("reading");
        if (term == null || term.isEmpty() || term.length() > 120) return "[]";
        if (kana == null || kana.length() > 120) {
            kana = "";
            if (term.matches("[ぁ-ゖァ-ヶー]+")) {
                StringBuilder normalized = new StringBuilder();
                for (char c : term.toCharArray()) normalized.append(c >= 'ァ' && c <= 'ヶ' ? (char)(c - 0x60) : c);
                kana = normalized.toString();
            }
        }
        if (reading == null || reading.length() > 120) reading = "";
        SQLiteDatabase db = database();
        JSONArray result = new JSONArray();
        try (Cursor sources = db.rawQuery("SELECT id,title FROM sources ORDER BY id", null)) {
            while (sources.moveToNext()) {
                JSONArray entries = new JSONArray();
                String sql = "SELECT DISTINCT term,reading,tags,definitions FROM entries WHERE source=? AND "
                    + (kana.isEmpty() ? "term=?" : "(term=? OR term=? OR reading=?)")
                    + " ORDER BY (term=?) DESC,(reading=?) DESC LIMIT 12";
                String id = sources.getString(0);
                String[] args = kana.isEmpty()
                    ? new String[]{id, term, term, reading}
                    : new String[]{id, term, kana, kana, term, reading};
                try (Cursor rows = db.rawQuery(sql, args)) {
                    while (rows.moveToNext()) {
                        entries.put(new JSONObject().put("term", rows.getString(0))
                            .put("reading", rows.getString(1)).put("tags", rows.getString(2))
                            .put("definitions", new JSONArray(rows.getString(3))));
                    }
                }
                result.put(new JSONObject().put("title", sources.getString(1)).put("entries", entries));
            }
        }
        return result.toString();
    }

}