package com.maple.bzoffline;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;

public final class MainActivity extends Activity {
    private static final String BASE="http://127.0.0.1:18766";
    private static volatile boolean nodeStarted=false;
    private static volatile String nodeError=null;
    private FrameLayout content;
    private StartupScreen progress;
    private GamePane active;
    private boolean managing, switching;
    private OfficialFloatMenu floating;
    private ValueCallback<android.net.Uri[]> pendingFiles;
    private String pendingBackup;
    private WebView backupOwner;
    private static final int SELECT_BACKUP=1001, SAVE_BACKUP=1002;
    private volatile boolean leaving;
    private boolean recoveringRenderer;
    public static native int startNode(String root,String saves);

    // Scope CJK fallback to this activity, including the WebView and native dialogs.
    @Override protected void attachBaseContext(android.content.Context base) {
        android.content.res.Configuration config = new android.content.res.Configuration(base.getResources().getConfiguration());
        // Android WebView chooses CJK fallback glyphs from the process locale
        // when it starts. The Activity configuration alone only affects native UI.
        java.util.Locale locale = java.util.Locale.forLanguageTag("zh-Hans-CN");
        android.os.LocaleList.setDefault(new android.os.LocaleList(locale));
        config.setLocale(locale);
        super.attachBaseContext(base.createConfigurationContext(config));
    }

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        hideSystemBars();
        FrameLayout screen=new FrameLayout(this);
        screen.setBackgroundColor(Color.rgb(252,245,227));
        setContentView(screen);
        content=new FrameLayout(this);
        screen.addView(content);
        progress=new StartupScreen(this);
        progress.showLog("正在准备游戏资源…","");
        content.addView(progress);
        floating=new OfficialFloatMenu(this,screen);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        new Thread(this::prepare,"offline-bootstrap").start();
    }
    private void hideSystemBars() {
        getWindow().setFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN,
            android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            android.view.WindowManager.LayoutParams layout=getWindow().getAttributes();
            layout.layoutInDisplayCutoutMode=android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            getWindow().setAttributes(layout);
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(true);
            android.view.WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null){controller.hide(android.view.WindowInsets.Type.statusBars()|android.view.WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);}
        }
    }
    @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused)hideSystemBars();}
    private void status(String text){
        runOnUiThread(()->{if(!leaving)progress.showLog(text,"");});
    }
    private String runtimeKey;
    private void prepare(){try{
        File runtime=LocalResources.prepare(this,this::status);
        runtimeKey=runtime.getName();
        // Preserve the existing offline save directory across the in-place update.
        File saves=new File(getFilesDir(),"saves-0.6.0");saves.mkdirs();
        status("正在启动手机内的本地服务…");
        synchronized(MainActivity.class){if(!nodeStarted){new File(saves,"startup-error.log").delete();nodeStarted=true;System.loadLibrary("node");System.loadLibrary("bznode");new Thread(()->{try{int code=startNode(runtime.getAbsolutePath(),saves.getAbsolutePath());nodeError="本地运行库已退出："+code;}catch(Throwable e){nodeError=e.toString();}},"node-server").start();}}
        boolean ready=false;for(int i=0;i<600&&!leaving;i++){if(nodeError!=null)throw new IOException(nodeError);File startupError=new File(saves,"startup-error.log");if(startupError.exists()){try(InputStream in=new FileInputStream(startupError)){throw new IOException(readText(in));}}try{HttpURLConnection c=(HttpURLConnection)new URL(BASE+"/api/health").openConnection();c.setConnectTimeout(500);c.setReadTimeout(500);try{
            if(c.getResponseCode()==200)try(InputStream in=c.getInputStream()){
                JSONObject health=new JSONObject(readText(in));
                ready=health.optBoolean("offline")&&health.optInt("pid")==android.os.Process.myPid();
            }
        }finally{c.disconnect();}if(ready)break;}catch(IOException ignored){}Thread.sleep(200);}
        if(!ready)throw new IOException("本地服务启动超时，可在重新打开应用后重试。");
        runOnUiThread(()->{if(leaving)return;content.removeView(progress);startGame();getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});
    }catch(Throwable e){status("启动未完成\n"+e.getMessage()+"\n\n存档与账号保存在应用内部，更新 APK 会保留。\n卸载应用会清除存档。");android.util.Log.e("MapleBZ", "bootstrap",e);}}
    private static String readText(InputStream in)throws IOException{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}
    private boolean local(String value){try{URI u=new URI(value);return "about".equals(u.getScheme())||"data".equals(u.getScheme())||"blob".equals(u.getScheme())||("http".equals(u.getScheme())&&"127.0.0.1".equals(u.getHost())&&u.getPort()==18766);}catch(Exception e){return false;}}
    private WebView createWebView(){WebView w=new WebView(this);WebSettings s=w.getSettings();
        s.setStandardFontFamily("sans-serif");
        s.setSansSerifFontFamily("sans-serif");
        s.setJavaScriptEnabled(true);s.setUserAgentString(s.getUserAgentString()+" MapleBZOffline/1.1.2");s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMediaPlaybackRequiresUserGesture(false);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setCacheMode(WebSettings.LOAD_DEFAULT);android.webkit.CookieManager.getInstance().setAcceptCookie(true);
        w.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView view,ValueCallback<android.net.Uri[]> callback,FileChooserParams params){if(pendingFiles!=null)pendingFiles.onReceiveValue(null);pendingFiles=callback;android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);intent.setType(java.util.Arrays.asList(params.getAcceptTypes()).contains("application/zip")?"application/zip":"application/json");try{startActivityForResult(intent,SELECT_BACKUP);}catch(Exception error){pendingFiles.onReceiveValue(null);pendingFiles=null;}return true;}@Override public boolean onJsAlert(WebView view,String url,String message,JsResult r){new android.app.AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,x)->r.confirm()).setOnCancelListener(d->r.cancel()).show();return true;}@Override public boolean onJsConfirm(WebView view,String url,String message,JsResult r){new android.app.AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,x)->r.confirm()).setNegativeButton("取消",(d,x)->r.cancel()).setOnCancelListener(d->r.cancel()).show();return true;}});
        w.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest r){return !local(r.getUrl().toString());}@Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){if(local(r.getUrl().toString()))return null;return new WebResourceResponse("text/plain","UTF-8",403,"Offline mode",null,new ByteArrayInputStream(new byte[0]));}@Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){android.util.Log.e("MapleBZ","WebView renderer exited");recoverRenderer();return true;}});
        return w;
    }
    public final class LocalFiles {
        private final WebView owner;
        LocalFiles(WebView owner){this.owner=owner;}
        @JavascriptInterface public void saveBackup(String data){
            if(data==null||data.length()>64*1024*1024)return;
            runOnUiThread(()->{
                if(!managing||active==null||active.game!=owner||pendingBackup!=null)return;
                pendingBackup=data;backupOwner=owner;
                android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(android.content.Intent.EXTRA_TITLE,"MapleBZ-backup-"+new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.ROOT).format(new java.util.Date())+".json");
                try{startActivityForResult(intent,SAVE_BACKUP);}catch(Exception error){backupResult(false,false,error.getMessage());}
            });
        }
    }
    private void backupResult(boolean ok,boolean canceled,String error){
        JSONObject result=new JSONObject();
        try{result.put("ok",ok);result.put("canceled",canceled);result.put("error",error);}catch(Exception ignored){}
        WebView owner=backupOwner;pendingBackup=null;backupOwner=null;
        if(owner!=null)owner.evaluateJavascript("document.getElementById('local-manager')?.contentWindow?.dispatchEvent(new CustomEvent('local-backup-saved',{detail:"+result.toString()+"}))",null);
    }
    @Override protected void onActivityResult(int request,int result,android.content.Intent data){
        super.onActivityResult(request,result,data);
        if(request==SELECT_BACKUP){
            if(pendingFiles!=null){pendingFiles.onReceiveValue(result==RESULT_OK&&data!=null&&data.getData()!=null?new android.net.Uri[]{data.getData()}:null);pendingFiles=null;}
        }else if(request==SAVE_BACKUP){
            if(result!=RESULT_OK||data==null||data.getData()==null){backupResult(false,true,null);return;}
            String backup=pendingBackup;android.net.Uri uri=data.getData();
            new Thread(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null||backup==null)throw new IOException("无法写入所选文件");
                    out.write(backup.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    runOnUiThread(()->backupResult(true,false,null));
                }catch(Exception error){runOnUiThread(()->backupResult(false,false,error.getMessage()));}
            },"backup-export").start();
        }
    }
    private final class GamePane extends FrameLayout {
        final WebView game;
        final OfficialAccountUI accounts;
        boolean signedIn,ready,disposed;
        GamePane(){
            super(MainActivity.this);
            game=createWebView();
            addView(game);
            accounts=new OfficialAccountUI(MainActivity.this,game,this);
            game.addJavascriptInterface(this,"MapleBZHost");
            game.addJavascriptInterface(new LocalFiles(game),"LocalFiles");
        }
        private void updateMenu(){if(this==active&&!managing)refreshMenu();}
        @JavascriptInterface public void showAccountLogin(String initial,String saved){
            runOnUiThread(()->{
                if(disposed)return;
                signedIn=ready=false;
                accounts.showLogin(initial,saved);
                accounts.setCovered(managing);
                updateMenu();
            });
        }
        @JavascriptInterface public void accountLoginFinished(String error,boolean remembered){
            runOnUiThread(()->{
                if(disposed||!accounts.signingIn())return;
                accounts.loginFinished(error,remembered);
                signedIn=error.isEmpty();
                updateMenu();
            });
        }
        @JavascriptInterface public void accountReady(){
            runOnUiThread(()->{if(!disposed&&signedIn&&!ready){ready=true;updateMenu();}});
        }
        @JavascriptInterface public void exitGame(){runOnUiThread(()->{if(active==this&&!managing)MainActivity.this.exitGame();});}
        @JavascriptInterface public boolean floatingVisible(){return floating.isVisible();}
        @JavascriptInterface public void setFloatingVisible(boolean visible){
            runOnUiThread(()->{if(active==this&&!managing)floating.setVisible(visible);});
        }
        void dispose(){
            disposed=true;
            accounts.destroy();
            removeView(game);
            game.destroy();
        }
    }
    private void startGame(){
        active=new GamePane();
        content.addView(active);
        // Reuse only assets from the same verified game.zip across cold starts.
        android.content.SharedPreferences cache=getSharedPreferences("resource-cache",MODE_PRIVATE);
        if(!runtimeKey.equals(cache.getString("runtime",""))){
            active.game.clearCache(true);
            cache.edit().putString("runtime",runtimeKey).apply();
        }
        active.game.loadUrl(BASE+"/");
    }
    private void refreshMenu(){floating.page(managing,active.ready);}
    private android.app.AlertDialog switchPrompt;
    private boolean canSwitch(){
        return active!=null&&!leaving&&!recoveringRenderer&&!switching&&pendingBackup==null&&pendingFiles==null;
    }
    void confirmManagementSwitch(){
        if(!canSwitch()||switchPrompt!=null)return;
        final GamePane owner=active;
        final boolean fromAdmin=managing;
        switchPrompt=new android.app.AlertDialog.Builder(this)
            .setMessage(fromAdmin?"确认返回游戏吗？":"确认切换到服务端管理吗？")
            .setNegativeButton("取消",null)
            .setPositiveButton("确定",(dialog,which)->{
                if(active==owner&&managing==fromAdmin)toggleManagement();
            }).create();
        switchPrompt.setOnDismissListener(dialog->{if(dialog==switchPrompt)switchPrompt=null;});
        switchPrompt.show();
    }
    private void toggleManagement(){
        if(!canSwitch())return;
        final GamePane pane=active;
        final boolean open=!managing;
        switching=true;
        pane.game.evaluateJavascript("window.LocalGame?.setManagement?.("+open+")",value->{
            if(pane!=active||leaving)return;
            switching=false;
            if(!"true".equals(value))return;
            managing=open;
            pane.accounts.setCovered(open);
            if(open||!pane.accounts.signingIn())pane.game.requestFocus();
            refreshMenu();
        });
    }
    private void disposePages(){
        if(switchPrompt!=null){switchPrompt.dismiss();switchPrompt=null;}
        switching=managing=false;
        content.removeAllViews();
        if(active!=null)active.dispose();
        active=null;
        backupOwner=null;
    }
    private void recoverRenderer(){
        if(recoveringRenderer||leaving)return;
        recoveringRenderer=true;
        floating.suspend();
        content.post(()->{
            if(leaving)return;
            disposePages();
            startGame();
            Toast.makeText(this,"绘制进程已恢复，请重新登录。",Toast.LENGTH_LONG).show();
            recoveringRenderer=false;
        });
    }
    private void release(GamePane pane){
        if(pane!=null)pane.game.evaluateJavascript("if(window.LocalGame&&LocalGame.sessionID)navigator.sendBeacon('/local/logout',JSON.stringify({serverID:LocalGame.serverID,roleID:LocalGame.roleID,sessionID:LocalGame.sessionID}));",null);
    }
    private void exitGame(){
        if(leaving)return;
        leaving=true;
        release(active);
        content.postDelayed(this::finish,150);
    }
    @Override public void onBackPressed(){
        if(switching)return;
        if(managing)toggleManagement();
        else if(active!=null&&active.ready)active.game.evaluateJavascript("LocalGame.confirmExit()",null);
        else exitGame();
    }
    @Override protected void onDestroy(){
        leaving=true;
        floating.destroy();
        disposePages();
        super.onDestroy();
    }
}
