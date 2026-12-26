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

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int IMPORT = 1;
    private static final int EXPORT = 2;
    private String waitingFrame;
    private void syncScan(){
        if(pagePort==null)return;
        try{
            JSONObject message=new JSONObject().put("active",ScanService.running);
            if(waitingFrame!=null)message.put("frame",waitingFrame);
            pagePort.postMessage(new WebMessage(message.toString()));waitingFrame=null;
        }catch(Exception ignored){}
    }
    @Override protected void onResume(){super.onResume();syncScan();}
    private void permission(){
        try {
            if(!android.provider.Settings.canDrawOverlays(this)){
                startActivityForResult(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())),91);
            } else {
                android.media.projection.MediaProjectionManager pm=getSystemService(android.media.projection.MediaProjectionManager.class);
                if(android.os.Build.VERSION.SDK_INT>=34)startActivityForResult(pm.createScreenCaptureIntent(android.media.projection.MediaProjectionConfig.createConfigForDefaultDisplay()),92);
                else startActivityForResult(pm.createScreenCaptureIntent(),92);
            }
        } catch(Exception e){notifyUser("Không hỗ trợ chia sẻ màn hình. Hãy dùng Mở ảnh.");}
    }
    private void enable(){
        if(ScanService.running){syncScan();return;}
        new AlertDialog.Builder(this).setTitle("Hibana OCR")
          .setMessage("Cho phép hiển thị bóng nổi rồi chọn chia sẻ toàn màn hình. Chạm OCR để tra ngay trên ứng dụng đang mở. Chạm chỗ trống để đóng lớp tra từ. Không lưu ảnh vào thư viện. Nhấn giữ bóng để dừng chia sẻ.")
          .setPositiveButton("Tiếp tục",(d,w)->permission()).setNegativeButton("Hủy",null).show();
    }
    private WebView web;
    private volatile SQLiteDatabase dictionaries;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingBackup;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        try { routeRedirects = new JSONObject(new String(readBounded(getAssets().open("site/redirects.json"), 100000), StandardCharsets.UTF_8)); } catch (Exception ignored) {}
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (local(request.getUrl())) return false;
                if (request.isForMainFrame() && "https".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (local(Uri.parse(url))) installPort();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!local(request.getUrl())) return null;
                if (!"GET".equals(request.getMethod())) return error(403, "Forbidden");
                return serve(request.getUrl(), request.getRequestHeaders());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    String[] accepted = params.getAcceptTypes();
                    if (accepted.length == 1 && accepted[0].contains("/")) picker.setType(accepted[0]);
                    else if (accepted.length > 1) picker.putExtra(Intent.EXTRA_MIME_TYPES, accepted);
                    startActivityForResult(picker, IMPORT);
                    return true;
                } catch (android.content.ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton(android.R.string.ok, (dialog, which) -> result.confirm())
                    .setNegativeButton(android.R.string.cancel, (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/");
    }

    private static final String ORIGIN = "https://" + HOST;
    private WebMessagePort pagePort;
    private JSONObject routeRedirects;

    private WebResourceResponse serve(Uri url, Map<String, String> headers) {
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

    private WebResourceResponse asset(String asset, String mime) {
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

    private void installPort() {
        if (pagePort != null) pagePort.close();
        WebMessagePort[] channel = web.createWebMessageChannel();
        pagePort = channel[0];
        pagePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort from, WebMessage message) {
                try {
                    JSONObject request = new JSONObject(message.getData());
                    String type=request.optString("type");
                    if(type.equals("enable")){enable();return;}
                    if(type.equals("stop")){stopService(new Intent(MainActivity.this,ScanService.class));web.postDelayed(MainActivity.this::syncScan,400);return;}
                    if(type.equals("return")){moveTaskToBack(true);return;}
                    if(type.equals("sync")){syncScan();return;}
                    if ("save".equals(request.optString("type"))) {
                        String name = request.optString("name");
                        String data = request.optString("data");
                        if (!name.matches("[^/\\\\\\p{Cntrl}]{1,140}\\.(json|csv|apkg|zip|txt)") || data.length() > 30_000_000) return;
                        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                        if (pendingBackup != null) return;
                        pendingBackup = bytes;
                        try {
                            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                                .setType(name.endsWith(".json") ? "application/json" : name.endsWith(".csv") ? "text/csv" : "application/octet-stream")
                                .putExtra(Intent.EXTRA_TITLE, name);
                            startActivityForResult(save, EXPORT);
                        } catch (Exception e) { pendingBackup = null; notifyUser("Không mở được trình lưu file"); }
                    }
                } catch (Exception ignored) { }
            }
        });
        web.postWebMessage(new WebMessage("hibana-mobile", new WebMessagePort[]{channel[1]}), Uri.parse(ORIGIN));
    }

    private boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    private WebResourceResponse response(String mime, String body) {
        return new WebResourceResponse(mime, "UTF-8", new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    private WebResourceResponse error(int status, String reason) {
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

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request==91){if(android.provider.Settings.canDrawOverlays(this))permission();else notifyUser("Chưa cấp quyền hiển thị bóng nổi");return;}
        if(request==92){
            if(result==RESULT_OK&&data!=null){
                startForegroundService(new Intent(this,ScanService.class).putExtra("grant",data));
                web.postDelayed(this::syncScan,650);
            }
            return;
        }
        if (request == IMPORT && fileCallback != null) {
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            if (result == RESULT_OK && data != null && data.getClipData() != null) {
                Uri[] files = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
                callback.onReceiveValue(files);
            } else if (result == RESULT_OK && data != null && data.getData() != null) {
                callback.onReceiveValue(new Uri[]{data.getData()});
            } else {
                callback.onReceiveValue(null);
            }
        } else if (request == EXPORT) {
            byte[] backup = pendingBackup;
            pendingBackup = null;
            if (result != RESULT_OK || data == null || data.getData() == null || backup == null) return;
            try (OutputStream stream = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (stream == null) throw new IOException("No output stream");
                stream.write(backup);
                notifyUser("Đã lưu file / Backup saved");
            } catch (IOException e) {
                notifyUser("Không ghi được file / Could not save backup");
            }
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){if(document.querySelector('.scanner')){window.dispatchEvent(new Event('hibana-back'));return true}return false})()", value->{
            if(!"true".equals(value)){if(web.canGoBack())web.goBack();else moveTaskToBack(true);}
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (pagePort != null) pagePort.close();
        
        web.destroy();
        super.onDestroy();
    }

    private void notifyUser(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }
}
