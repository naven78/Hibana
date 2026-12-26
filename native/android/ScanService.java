package com.kanadojo.weboffline;
import android.app.*;
import android.webkit.*;
import android.net.Uri;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.*;
import android.widget.*;
import java.io.ByteArrayOutputStream;
import java.util.UUID;

public class ScanService extends Service {
    static volatile boolean running;
    private static byte[] frame;
    private static String token;
    static synchronized byte[] take(String key) {
        if (key==null || !key.equals(token)) return null;
        byte[] result=frame;discard();return result;
    }
    static synchronized void discard() {frame=null;token=null;}
    static synchronized void discard(String key) {if(key!=null && key.equals(token))discard();}
    private final Handler main=new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private WindowManager.LayoutParams layout;
    private TextView bubble;
    private MediaProjection projection;
    private VirtualDisplay display;
    private volatile ImageReader reader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private volatile boolean pending;
    private volatile long generation=0;
    private final java.util.concurrent.atomic.AtomicBoolean armed=new java.util.concurrent.atomic.AtomicBoolean(false);
    private int w,h,dpi,attempts;
    private LinearLayout nativePanel;
    private TextView statusText;
    private Button modelButton;
    private ProgressBar nativeProgress;
    private WindowManager.LayoutParams panelLayout;
    private String engine="manga";
    private final Runnable timeout=()->{
        if(!pending||!armed.compareAndSet(true,false))return;
        if(attempts<3){
            showStatus("Đang chờ ảnh màn hình…",true);
            scheduleCapture(350);
        }else fail("Không nhận được ảnh. Hãy chọn chia sẻ toàn màn hình rồi quét lại.");
    };
    public IBinder onBind(Intent i){return null;}
    private void size(){
        DisplayMetrics m=new DisplayMetrics();
        windows.getDefaultDisplay().getRealMetrics(m);
        resizeTo(m.widthPixels,m.heightPixels,m.densityDpi);
    }
    private void resizeTo(int width,int height,int density){
        double scale=Math.min(1,2200.0/Math.max(width,height));
        w=Math.max(1,(int)(width*scale));h=Math.max(1,(int)(height*scale));dpi=Math.max(1,(int)(density*scale));
    }
    private ImageReader newReader(){
        ImageReader next=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
        next.setOnImageAvailableListener(this::onFrame,captureHandler);
        return next;
    }
    private void changeReader(int width,int height){
        if(!running||display==null||width<=0||height<=0)return;
        int oldW=w,oldH=h,oldDpi=dpi;
        resizeTo(width,height,getResources().getDisplayMetrics().densityDpi);
        if(w==oldW&&h==oldH)return;
        ImageReader previous=reader;
        ImageReader next=null;
        try {
            next=newReader();
            reader=next;
            display.resize(w,h,dpi);
            display.setSurface(next.getSurface());
            if(previous!=null)previous.close();
        }catch(Exception e){
            reader=previous;w=oldW;h=oldH;dpi=oldDpi;
            if(next!=null)next.close();
            try{display.resize(w,h,dpi);if(previous!=null)display.setSurface(previous.getSurface());}catch(Exception ignored){}
            if(pending)fail("Không đổi được kích thước ảnh. Hãy bật lại OCR.");
        }
    }
    public int onStartCommand(Intent i,int flags,int id){
        if(i==null||"stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        if(running)return START_NOT_STICKY;
        try{
            String channel="screen-lookup";
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(channel,"Hibana OCR",NotificationManager.IMPORTANCE_LOW));
            PendingIntent off=PendingIntent.getService(this,77,new Intent(this,ScanService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            int icon=getApplicationInfo().icon;
            Notification note=new Notification.Builder(this,channel).setSmallIcon(icon).setContentTitle("Hibana OCR")
                .setContentText("Chạm bóng để quét · Nhấn giữ để dừng").setOngoing(true).addAction(icon,"Dừng OCR",off).build();
            if(Build.VERSION.SDK_INT>=29) startForeground(83,note,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            else startForeground(83,note);
            Intent grant=i.getParcelableExtra("grant");
            projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,grant);
            projection.registerCallback(new MediaProjection.Callback(){
                public void onStop(){stopSelf();}
                @Override public void onCapturedContentResize(int width,int height){changeReader(width,height);}
            },main);
            windows=getSystemService(WindowManager.class);
            size();
            engine=getSharedPreferences("hibana_ocr",MODE_PRIVATE).getString("engine","manga");
            if(!"v5".equals(engine))engine="manga";
            captureThread=new HandlerThread("HibanaCapture");
            captureThread.start();
            captureHandler=new Handler(captureThread.getLooper());
            // Keep one valid surface attached for the projection session. Frames are
            // drained and closed unless the user explicitly requests a scan.
            reader=newReader();
            display=projection.createVirtualDisplay("Hibana OCR",w,h,dpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,main);
            if(display==null)throw new IllegalStateException();
            showBubble();running=true;
            showStatus("Chọn model OCR trước khi quét.",true);
            prepareOverlay();
            Toast.makeText(this,"Chạm OCR để quét · Giữ để tắt",Toast.LENGTH_LONG).show();
        }catch(Exception e){Toast.makeText(this,"Không thể bật OCR. Kiểm tra quyền chia sẻ màn hình.",Toast.LENGTH_LONG).show();stopSelf();}
        return START_NOT_STICKY;
    }
    private void showBubble(){
        int px=Math.round(54*getResources().getDisplayMetrics().density);
        bubble=new TextView(this);
        bubble.setText("OCR");bubble.setTextSize(13);bubble.setTypeface(Typeface.DEFAULT_BOLD);bubble.setTextColor(0xfff3efff);bubble.setGravity(Gravity.CENTER);
        android.graphics.drawable.GradientDrawable circle=new android.graphics.drawable.GradientDrawable();
        circle.setShape(android.graphics.drawable.GradientDrawable.OVAL);circle.setColor(0xed222447);circle.setStroke(5,0xffbcb6ff);
        bubble.setBackground(circle);bubble.setContentDescription("Hibana OCR");
        layout=new WindowManager.LayoutParams(px,px,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
        layout.gravity=Gravity.TOP|Gravity.LEFT;layout.x=getResources().getDisplayMetrics().widthPixels-px-12;layout.y=px*2;
        bubble.setOnClickListener(v->grab());
        bubble.setOnTouchListener(new View.OnTouchListener(){
            float x,y;int l,t;boolean moved,held;
            final Runnable hold=()->{held=true;stopSelf();};
            public boolean onTouch(View v,MotionEvent e){
                switch(e.getActionMasked()){
                case MotionEvent.ACTION_DOWN:x=e.getRawX();y=e.getRawY();l=layout.x;t=layout.y;moved=held=false;main.postDelayed(hold,750);break;
                case MotionEvent.ACTION_MOVE:
                    int dx=(int)(e.getRawX()-x),dy=(int)(e.getRawY()-y);
                    if(Math.abs(dx)+Math.abs(dy)>ViewConfiguration.get(ScanService.this).getScaledTouchSlop()){moved=true;main.removeCallbacks(hold);}
                    if(moved&&!held){layout.x=Math.max(0,Math.min(l+dx,getResources().getDisplayMetrics().widthPixels-px));layout.y=Math.max(0,Math.min(t+dy,getResources().getDisplayMetrics().heightPixels-px));windows.updateViewLayout(v,layout);}break;
                case MotionEvent.ACTION_UP:main.removeCallbacks(hold);if(!moved&&!held)v.performClick();break;
                case MotionEvent.ACTION_CANCEL:main.removeCallbacks(hold);break;
                }return true;
            }
        });
        windows.addView(bubble,layout);
    }
    private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private android.graphics.drawable.GradientDrawable rounded(int color,int radius){
        android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();
        bg.setColor(color);bg.setCornerRadius(dp(radius));return bg;
    }
    private Button panelButton(String label,View.OnClickListener click){
        Button b=new Button(this);b.setText(label);b.setTextSize(12);b.setAllCaps(false);
        b.setMinWidth(0);b.setMinimumWidth(0);b.setMinHeight(dp(36));b.setMinimumHeight(dp(36));
        b.setPadding(dp(8),0,dp(8),0);b.setTextColor(0xfff5f4ff);
        b.setBackground(rounded(0xff383b65,14));b.setOnClickListener(click);return b;
    }
    private void setEngine(String id){
        if(!"manga".equals(id)&&!"v5".equals(id))return;
        if(engine.equals(id))return;
        engine=id;getSharedPreferences("hibana_ocr",MODE_PRIVATE).edit().putString("engine",id).apply();
        if(modelButton!=null)modelButton.setText("manga".equals(id)?"Manga ▾":"v5 ▾");
        if(!pending&&nativePanel!=null){statusText.setText("Đang tải model.");nativeProgress.setVisibility(View.VISIBLE);}
        if(sheet==null)prepareOverlay();
        if(webReady)event("hibana-native-engine",org.json.JSONObject.quote(id));
    }
    private void showStatus(String message,boolean busy){
        if(!running||windows==null)return;
        try {
            if(nativePanel==null){
                nativePanel=new LinearLayout(this);nativePanel.setOrientation(LinearLayout.VERTICAL);
                nativePanel.setPadding(dp(10),dp(7),dp(10),dp(7));nativePanel.setBackground(rounded(0xf5171a34,18));
                statusText=new TextView(this);statusText.setTextSize(13);statusText.setTextColor(0xffeeeaff);
                nativePanel.addView(statusText,new LinearLayout.LayoutParams(-1,-2));
                nativeProgress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
                nativeProgress.setIndeterminate(true);nativePanel.addView(nativeProgress,new LinearLayout.LayoutParams(-1,dp(4)));
                LinearLayout row=new LinearLayout(this);row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(0,dp(5),0,0);
                modelButton=panelButton("manga".equals(engine)?"Manga ▾":"v5 ▾",v->{
                    LinearLayout pick=new LinearLayout(this);pick.setOrientation(LinearLayout.VERTICAL);pick.setPadding(dp(5),dp(5),dp(5),dp(5));pick.setBackground(rounded(0xff232645,12));
                    if(nativePanel.getChildCount()>3){nativePanel.removeViewAt(3);return;}
                    pick.addView(panelButton("PaddleOCR v6 Manga",x->{setEngine("manga");nativePanel.removeView(pick);}));
                    pick.addView(panelButton("PaddleOCR v5",x->{setEngine("v5");nativePanel.removeView(pick);}));
                    nativePanel.addView(pick);
                });
                row.addView(modelButton,new LinearLayout.LayoutParams(0,-2,1));
                row.addView(panelButton("Quét",v->{hideLayer();grab();}),new LinearLayout.LayoutParams(0,-2,1));
                row.addView(panelButton("×",v->hideLayer()),new LinearLayout.LayoutParams(dp(40),-2));
                nativePanel.addView(row,new LinearLayout.LayoutParams(-1,-2));
                int width=Math.min(dp(340),getResources().getDisplayMetrics().widthPixels-dp(24));
                panelLayout=new WindowManager.LayoutParams(width,-2,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
                panelLayout.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;panelLayout.y=dp(16);
                windows.addView(nativePanel,panelLayout);
            }
            statusText.setText(message);nativeProgress.setVisibility(busy?View.VISIBLE:View.GONE);
            nativePanel.setVisibility(View.VISIBLE);
            if(bubble!=null)bubble.setVisibility(View.INVISIBLE);
        }catch(Exception e){android.util.Log.w("HibanaOCR","Could not show native status",e);}
    }
    private void removeStatus(){
        if(nativePanel!=null&&nativePanel.isAttachedToWindow())try{windows.removeViewImmediate(nativePanel);}catch(Exception ignored){}
        nativePanel=null;statusText=null;modelButton=null;nativeProgress=null;panelLayout=null;
    }
    private void promoteStatus(){
        if(nativePanel==null||!nativePanel.isAttachedToWindow())return;
        try{windows.removeViewImmediate(nativePanel);windows.addView(nativePanel,panelLayout);}catch(Exception ignored){}
    }
    private void grab(){
        if(pending||!running)return;
        pending=true;generation++;attempts=0;
        if(sheet==null)prepareOverlay();
        showStatus("Đang chuẩn bị quét…",true);
        scheduleCapture(260);
    }
    private void scheduleCapture(long delay){
        final long current=generation;
        main.postDelayed(()->{if(current==generation)armCapture();},delay);
    }
    private void armCapture(){
        if(!running||!pending)return; if(reader==null){fail("Không có nguồn ảnh. Hãy bật lại OCR.");return;}
        attempts++;
        // Hide our own controls only while acquiring a new frame so OCR never
        // reads its own labels. Restore feedback between retries.
        if(nativePanel!=null)nativePanel.setVisibility(View.INVISIBLE);
        if(bubble!=null)bubble.setVisibility(View.INVISIBLE);
        armed.set(true);
        main.removeCallbacks(timeout);main.postDelayed(timeout,1500);
    }
    private void onFrame(ImageReader r){
        if(reader!=r)return;
        final long current=generation;
        try(Image img=r.acquireLatestImage()){
            if(img==null||!pending||!armed.compareAndSet(true,false))return;
            final int width=img.getWidth(),height=img.getHeight();
            Image.Plane plane=img.getPlanes()[0];
            Bitmap padded=Bitmap.createBitmap(plane.getRowStride()/plane.getPixelStride(),height,Bitmap.Config.ARGB_8888);
            padded.copyPixelsFromBuffer(plane.getBuffer());
            Bitmap shot=Bitmap.createBitmap(padded,0,0,width,height);
            if(shot!=padded)padded.recycle();
            main.post(()->{if(running&&pending&&current==generation){main.removeCallbacks(timeout);showStatus("Đang xử lý ảnh…",true);}});
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try{if(!shot.compress(Bitmap.CompressFormat.PNG,100,bytes))throw new java.io.IOException("encode");}
            finally{shot.recycle();}
            final byte[] png=bytes.toByteArray();
            main.post(()->{if(running&&pending&&current==generation)deliver(png);});
        }catch(Exception|OutOfMemoryError e){
            armed.set(false);
            main.post(()->{if(reader==r&&running&&pending&&current==generation)fail("Không đọc được ảnh màn hình. Hãy quét lại.");});
        }
    }
    private final class OnlineLens {
        private final WebView source;
        private final java.util.concurrent.atomic.AtomicBoolean busy=new java.util.concurrent.atomic.AtomicBoolean();
        OnlineLens(WebView v){source=v;}
        @JavascriptInterface public void send(String id,String payload){
            if(id==null||!id.matches("[a-f0-9-]{36}")||payload==null||payload.length()>16000000||!busy.compareAndSet(false,true))return;
            new Thread(()->{
                String result="";
                javax.net.ssl.HttpsURLConnection conn=null;
                try{
                    org.json.JSONObject cfg;
                    try(java.io.InputStream in=getAssets().open("lens-client.json")){
                        cfg=new org.json.JSONObject(new java.util.Scanner(in,"UTF-8").useDelimiter("\\A").next());
                    }
                    conn=(javax.net.ssl.HttpsURLConnection)new java.net.URL(cfg.getString("LENS_CRUPLOAD_ENDPOINT")).openConnection();
                    conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
                    conn.setConnectTimeout(6000);conn.setReadTimeout(12000);
                    conn.setRequestMethod("POST");conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type","application/x-protobuf");
                    conn.setRequestProperty("User-Agent",cfg.getString("DEFAULT_USER_AGENT"));
                    conn.setRequestProperty("X-Goog-Api-Key",cfg.getString("DEFAULT_API_KEY"));
                    byte[] data=android.util.Base64.decode(payload,android.util.Base64.NO_WRAP);
                    conn.setFixedLengthStreamingMode(data.length);
                    try(java.io.OutputStream stream=conn.getOutputStream()){stream.write(data);}
                    if(conn.getResponseCode()==200)try(java.io.InputStream stream=conn.getInputStream()){
                        ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[16384];int n;
                        while((n=stream.read(buf))!=-1){out.write(buf,0,n);if(out.size()>4194304)throw new java.io.IOException();}
                        result=android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP);
                    }
                }catch(Exception ignored){}finally{if(conn!=null)conn.disconnect();busy.set(false);}
                final String encoded=result;
                main.post(()->{if(sheet==source)source.evaluateJavascript("window['"+id+"']?.('"+encoded+"')",null);});
            }).start();
        }
    }
    private WebView sheet;
    private OverlayAssets store;
    private boolean fine=false;
    private boolean webReady;
    private String pendingKey;
    private boolean pendingFine;
    private void event(String type,String detail){
        if(sheet!=null&&webReady)sheet.evaluateJavascript("window.dispatchEvent(new CustomEvent('"+type+"',{detail:"+detail+"}))",null);
    }
    private void showFrame(){
        if(!webReady||!pending||pendingKey==null)return;
        String key=pendingKey;pendingKey=null;
        sheet.setVisibility(View.VISIBLE);
        event("hibana-native-frame","{key:"+org.json.JSONObject.quote(key)+",fine:"+pendingFine+"}");
        removeStatus();
    }
    private final Runnable watchdog=()->{if(sheet!=null&&!webReady){destroyLayer();fail("Không tải được giao diện OCR. Hãy quét lại.");}};
    private void ready(WebView source){
        if(sheet!=source||webReady)return;
        webReady=true;main.removeCallbacks(watchdog);
        event("hibana-native-engine",org.json.JSONObject.quote(engine));showFrame();
    }
    public final class ToolbarBridge {
        private final WebView source;
        ToolbarBridge(WebView view){source=view;}
        @JavascriptInterface public String getEngine(){return getSharedPreferences("hibana_ocr",MODE_PRIVATE).getString("engine","manga");}
        @JavascriptInterface public void setEngine(String id){main.post(()->{if(sheet==source)ScanService.this.setEngine(id);});}
        @JavascriptInterface public void ready(){main.post(()->ScanService.this.ready(source));}
        @JavascriptInterface public void modelState(String id,String message,boolean ready){
            main.post(()->{if(sheet!=source||!engine.equals(id))return;
                if(!pending&&nativePanel!=null){
                    statusText.setText(ready?"Model đã sẵn sàng. Bấm Quét.":message);
                    nativeProgress.setVisibility(ready||message.startsWith("Không")||message.startsWith("Unable")?View.GONE:View.VISIBLE);
                }
            });
        }
    }
    private void hideLayer(){
        main.removeCallbacks(timeout);armed.set(false);generation++;
        pendingKey=null;pending=false;
        event("hibana-native-clear","null");
        if(sheet!=null)sheet.setVisibility(View.GONE);
        removeStatus();discard();
        if(running&&bubble!=null)bubble.setVisibility(View.VISIBLE);
    }
    private void destroyLayer(){
        hideLayer();main.removeCallbacks(watchdog);webReady=false;
        WebView old=sheet;sheet=null;
        if(old!=null){
            if(old.isAttachedToWindow())try{windows.removeViewImmediate(old);}catch(Exception ignored){}
            old.stopLoading();old.destroy();
        }
    }
    private void action(String cmd){
        if("stop".equals(cmd)){stopSelf();return;}
        hideLayer();
        if("again".equals(cmd)||"fine".equals(cmd)){
            fine="fine".equals(cmd);
            grab();
        }
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration config){
        super.onConfigurationChanged(config);
        if(pending)hideLayer();
        if(windows!=null&&running){DisplayMetrics m=new DisplayMetrics();windows.getDefaultDisplay().getRealMetrics(m);changeReader(m.widthPixels,m.heightPixels);}
    }
    private void deliver(byte[] bytes){
        if(!running||!pending)return;
        final String key=UUID.randomUUID().toString();
        synchronized(ScanService.class){frame=bytes;token=key;}
        main.postDelayed(()->discard(key),60000);
        pendingKey=key;pendingFine=fine;fine=false;
        if(sheet==null)prepareOverlay();
        if(webReady)showFrame();
    }
    private void prepareOverlay(){
        if(!running||sheet!=null)return;
        try{
            if(store==null)store=new OverlayAssets(this);
            final WebView view=new WebView(this);
            sheet=view;webReady=false;
            try(java.io.InputStream lens=getAssets().open("lens-client.json")){view.addJavascriptInterface(new OnlineLens(view),"HibanaLens");}catch(java.io.IOException ignored){}
            view.setVisibility(View.GONE);
            view.addJavascriptInterface(new ToolbarBridge(view),"HibanaToolbar");
            showStatus("Đang tải giao diện OCR…",true);
            view.setBackgroundColor(Color.TRANSPARENT);
            WebSettings ws=view.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setAllowContentAccess(false);
            ws.setAllowFileAccess(false);
            ws.setTextZoom(100);
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            view.setDownloadListener((url,userAgent,disposition,mime,length)->{
                if(sheet==view){destroyLayer();fail("WebView không mở được tài liệu OCR. Hãy quét lại.");}
            });
            view.setWebChromeClient(new WebChromeClient(){
                @Override public boolean onConsoleMessage(ConsoleMessage message){
                    if(message.messageLevel()==ConsoleMessage.MessageLevel.ERROR)
                        android.util.Log.w("HibanaOCR","Script error at line "+message.lineNumber());
                    return true;
                }
            });
            view.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){
                    Uri url=request.getUrl();
                    if(request.isForMainFrame()&&store.local(url)&&url.getPath()!=null){
                        if(url.getPath().startsWith("/__scan/")){
                            main.post(()->{if(sheet==v)action(url.getLastPathSegment());});
                            return true;
                        }
                        // A local HTML document is permitted. Never allow an external
                        // navigation or a page that could expose the native bridge.
                        if("/overlay.html".equals(url.getPath()))return false;
                    }
                    return true;
                }
                @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
                    Uri u=request.getUrl();
                    if(!store.local(u)||!"GET".equals(request.getMethod()))return store.error(403,"Forbidden");
                    return store.serve(u,request.getRequestHeaders());
                }
                @Override public void onPageFinished(WebView v,String url){
                    if(sheet!=v)return;
                    // React mounts asynchronously. The explicit bridge handshake
                    // is primary; this check is an additional compatibility path.
                    main.postDelayed(()->{if(sheet==v)v.evaluateJavascript("!!document.querySelector('.tray')",ok->{if("true".equals(ok))ready(v);});},750);
                }
                @Override public void onReceivedError(WebView v,WebResourceRequest request,WebResourceError error){
                    if(request.isForMainFrame()&&sheet==v)main.post(()->{if(sheet==v){destroyLayer();fail("Không mở được giao diện OCR. Hãy quét lại.");}});
                }
                @Override public void onReceivedHttpError(WebView v,WebResourceRequest request,WebResourceResponse error){
                    if(request.isForMainFrame()&&sheet==v)main.post(()->{if(sheet==v){destroyLayer();fail("Không tải được giao diện OCR (HTTP "+error.getStatusCode()+").");}});
                }
                @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){
                    if(sheet==v)main.post(()->{if(sheet!=v)return;destroyLayer();fail("Không đủ bộ nhớ để quét");});
                    return true;
                }
            });
            WindowManager.LayoutParams lp=new WindowManager.LayoutParams(-1,-1,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
              WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN|
              WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS|WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
              PixelFormat.TRANSLUCENT);
            lp.gravity=Gravity.TOP|Gravity.LEFT;
            if(Build.VERSION.SDK_INT>=30){
                lp.setFitInsetsTypes(0);
                lp.layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            }else if(Build.VERSION.SDK_INT>=28)lp.layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            windows.addView(view,lp);promoteStatus();
            main.postDelayed(watchdog,25000);
            view.loadUrl("https://appassets.androidplatform.net/overlay.html#engine="+engine+"&prewarm=1");
        }catch(Exception e){destroyLayer();fail("Không mở được lớp tra từ");}
    }
    private void fail(String msg){
        main.removeCallbacks(timeout);armed.set(false);pending=false;generation++;
        if(running){showStatus(msg,false);if(nativePanel==null&&bubble!=null)bubble.setVisibility(View.VISIBLE);}
        android.util.Log.w("HibanaOCR",msg);
    }
    private void detach(){
        armed.set(false);main.removeCallbacks(timeout);
        try{if(display!=null)display.setSurface(null);}catch(Exception ignored){}
        ImageReader old=reader;reader=null;if(old!=null)old.close();
        if(captureThread!=null){captureThread.quitSafely();captureThread=null;}
    }
    public void onDestroy(){
        running=false;destroyLayer();if(store!=null)store.close();pending=false;main.removeCallbacksAndMessages(null);detach();
        if(display!=null)display.release();
        if(projection!=null)projection.stop();
        if(bubble!=null&&bubble.isAttachedToWindow())windows.removeView(bubble);
        discard();stopForeground(true);super.onDestroy();
    }
}