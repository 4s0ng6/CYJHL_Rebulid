package com.maple.bzonline;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceError;
import android.webkit.WebSettings;
import android.widget.FrameLayout;
import android.widget.Button;
import android.util.Log;
import java.io.ByteArrayInputStream;

/** HTTPS-only online shell; game logic and per-account saves live on the server. */
public class MainActivity extends Activity {
    private volatile ServerEndpoint endpoint;
    private WebView game;
    private FrameLayout screen;
    private volatile GameResources resources;
    private OfficialAccountUI accounts;
    private volatile boolean assetsPreparing=true;
    private volatile int assetProgress;
    private StartupScreen preparation;
    private boolean pageFinished,preparationFailed;
    private volatile HotUpdateManager updates;
    private static final java.util.concurrent.ExecutorService updateWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
    private Button retryUpdate;
    private String preparationMessage="正在准备游戏资源…";
    private final android.os.Handler startupHandler=new android.os.Handler(android.os.Looper.getMainLooper());
    private boolean startupConfirmed;
    private final Runnable startupTimeout=()->{
        if(!startupConfirmed&&!isFinishing()&&!isDestroyed())startupFailed("游戏未能完成启动，已保留此前完整资源。请重试更新");
    };
    private boolean allowed(Uri uri) {
        return endpoint != null && endpoint.allows(uri.toString());
    }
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

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        hideSystemBars();
        getWindow().setFlags(16777216,16777216);
        screen = new FrameLayout(this);
        screen.setBackgroundColor(Color.rgb(252,245,227)); setContentView(screen);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(252,245,227));
        WebSettings settings = game.getSettings();
        settings.setStandardFontFamily("sans-serif");
        settings.setSansSerifFontFamily("sans-serif");
        settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false); settings.setMediaPlaybackRequiresUserGesture(false);
        try {
            String version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            settings.setUserAgentString(settings.getUserAgentString()+" MapleBZOnline/"+version);
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            throw new IllegalStateException("Missing application package metadata", e);
        }
        WebView.setWebContentsDebuggingEnabled(false);
        game.addJavascriptInterface(new Object(){
            @android.webkit.JavascriptInterface public void exitGame(){runOnUiThread(()->finish());}
            @android.webkit.JavascriptInterface public void showAccountLogin(String initial,String savedAccounts){runOnUiThread(()->accounts.showLogin(initial,savedAccounts));}
            @android.webkit.JavascriptInterface public void accountLoginFinished(String error,boolean remembered){runOnUiThread(()->accounts.loginFinished(error,remembered));}
            @android.webkit.JavascriptInterface public void accountReady(){runOnUiThread(()->accounts.ready());}
            @android.webkit.JavascriptInterface public boolean floatingVisible(){return accounts.floatingVisible();}
            @android.webkit.JavascriptInterface public void setFloatingVisible(boolean visible){runOnUiThread(()->accounts.setFloatingVisible(visible));}
            @android.webkit.JavascriptInterface public boolean resourcesPreparing(){return assetsPreparing;}
            @android.webkit.JavascriptInterface public int resourceProgress(){return assetProgress;}
            @android.webkit.JavascriptInterface public String clientIdentity(){try{return updates==null?"{}":updates.identity();}catch(Exception error){return "{}";}}
            @android.webkit.JavascriptInterface public void checkForUpdate(){runOnUiThread(()->restartUpdate(false));}
            @android.webkit.JavascriptInterface public void confirmUpdate(String contentID,String clientReleaseID){
                updateWorker.execute(()->{try{if(!isDestroyed()&&updates!=null&&updates.confirm(contentID,clientReleaseID))runOnUiThread(()->{startupConfirmed=true;startupHandler.removeCallbacks(startupTimeout);});}catch(Exception error){runOnUiThread(()->startupFailed("无法确认更新："+error.getMessage()));}});
            }
        },"MapleBZHost");
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !allowed(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                if (allowed(request.getUrl()) && "GET".equals(request.getMethod()) && resources != null) {
                    String path=request.getUrl().getPath();
                    try {if(resources.isLocalPath(path)){
                        java.io.InputStream stream=resources.open(path);
                        if(stream==null)return new WebResourceResponse("text/plain","UTF-8",404,"Missing packaged asset",null,new ByteArrayInputStream(new byte[0]));
                        java.util.Map<String,String> headers=new java.util.HashMap<>();headers.put("Cache-Control","no-store");headers.put("Content-Security-Policy",endpoint.contentPolicy());
                        return new WebResourceResponse(GameResources.mime(path),"UTF-8",200,"OK",headers,stream);
                    }}catch(java.io.IOException problem){return new WebResourceResponse("text/plain","UTF-8",404,"Missing packaged asset",null,new ByteArrayInputStream(new byte[0]));}
                }
                if (allowed(request.getUrl()) || "data".equals(scheme) || "blob".equals(scheme) || "about".equals(scheme)) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError e) {
                if (request.isForMainFrame()) showError();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) showError();
            }
            @Override public void onPageFinished(WebView view, String url) {
                view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) {
                        if (isDestroyed() || isFinishing() || preparationFailed) return;
                        pageFinished=true;updatePreparation();
                    }
                });
            }
            @Override public void onReceivedSslError(WebView view, android.webkit.SslErrorHandler handler, android.net.http.SslError ssl) {
                handler.cancel(); showError();
            }
        });
        screen.addView(game, new FrameLayout.LayoutParams(-1,-1));
        game.setVisibility(View.GONE);
        preparation=new StartupScreen(this);
        preparation.showLog(preparationMessage, "");screen.addView(preparation,new FrameLayout.LayoutParams(-1,-1));
        accounts=new OfficialAccountUI(this,game,screen);
        retryUpdate=new Button(this);retryUpdate.setText("重试更新");retryUpdate.setVisibility(View.GONE);
        FrameLayout.LayoutParams retryLayout=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);screen.addView(retryUpdate,retryLayout);
        retryUpdate.setOnClickListener(view->restartUpdate(true));
        updateWorker.execute(this::prepare);
    }
    private void updatePreparation(){
        if(isFinishing()||isDestroyed()||preparationFailed)return;
        preparation.setVisibility(!assetsPreparing&&pageFinished?View.GONE:View.VISIBLE);
        preparation.showLog(preparationMessage, assetsPreparing && assetProgress > 0 ? assetProgress+"%" : "");
    }
    private void progress(String message){runOnUiThread(()->{if(isFinishing()||isDestroyed())return;preparationMessage=message;updatePreparation();});}
    private void restartUpdate(boolean retry){
        if(isFinishing()||isDestroyed())return;
        if(preparationFailed&&!retry)return;
        startupHandler.removeCallbacks(startupTimeout);game.stopLoading();
        getIntent().putExtra("retryUpdate",retry);recreate();
    }
    private void startupFailed(String message){
        if(isFinishing()||isDestroyed())return;
        startupHandler.removeCallbacks(startupTimeout);preparationFailed=true;
        game.stopLoading();game.setVisibility(View.GONE);accounts.destroy();
        preparation.setVisibility(View.VISIBLE);preparation.showLog(message, "");retryUpdate.setVisibility(View.VISIBLE);retryUpdate.setEnabled(false);
        updateWorker.execute(()->{try{if(updates!=null)updates.failedStartup();}catch(Exception error){Log.e("MapleBZBootstrap","Update rollback failed",error);}finally{runOnUiThread(()->{if(!isDestroyed())retryUpdate.setEnabled(true);});}});
    }
    private void prepare() {
        try {
            try(java.io.InputStream input=getAssets().open("server-endpoint.json")) {
                org.json.JSONObject config=new org.json.JSONObject(new String(
                    HotUpdateManager.readBounded(input,4096),java.nio.charset.StandardCharsets.UTF_8));
                if(config.getInt("schemaVersion")!=1)throw new java.io.IOException("不支持的服务地址配置");
                endpoint=new ServerEndpoint(config.getString("origin"));
            }
            org.json.JSONObject info;
            try(java.io.InputStream input=getAssets().open("online-package.json")) {
                java.io.ByteArrayOutputStream text=new java.io.ByteArrayOutputStream();byte[] buffer=new byte[8192];int n;while((n=input.read(buffer))!=-1)text.write(buffer,0,n);
                info=new org.json.JSONObject(text.toString("UTF-8"));
            }
            org.json.JSONObject bootstrap;
            try(java.io.InputStream input=getAssets().open("update-bootstrap.json")){
                bootstrap=new org.json.JSONObject(new String(HotUpdateManager.readBounded(input,UpdateManifest.MAX_ENVELOPE),java.nio.charset.StandardCharsets.UTF_8));
            }
            UpdateManifest base=UpdateManifest.verify(bootstrap.getJSONObject("manifest"),bootstrap.getJSONObject("trust"));
            GameArchive archive=new GameArchive(getAssets(),info.getInt("files"),info.getInt("deduplicatedFiles"),info.getLong("archiveBytes"));
            java.io.File home=getFilesDir();
            // A killed cleanup is safe to resume on the next launch. A full
            // device must recover space before even writing the small client.
            Runnable reclaim=()->LegacyResources.clean(home,error->Log.w("MapleBZBootstrap","Old resource cleanup deferred",error));
            if(home.getUsableSpace()<32L*1024*1024){
                progress("正在回收旧版资源空间…");
                reclaim.run();
            }else{
                new Thread(reclaim,"MapleBZ-resource-cleanup").start();
            }
            java.io.File folder=new java.io.File(home,"packaged-client");
            archive.prepareClient(folder,base);
            resources=new GameResources(folder,archive);
            assetsPreparing=false;assetProgress=100;
            int shell=getPackageManager().getPackageInfo(getPackageName(),0).versionCode;
            updates=new HotUpdateManager(new java.io.File(getFilesDir(),"updates-"+base.minShell+"-"+base.baselineID),bootstrap,shell,resources::packaged,new UpdateTransport.HTTPS(endpoint.origin),this::progress);
            boolean retry=getIntent().getBooleanExtra("retryUpdate",false);getIntent().removeExtra("retryUpdate");
            updates.prepare(retry);resources.useUpdates(updates);
            runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())load();});
        }catch(Exception problem){Log.e("MapleBZBootstrap","Resource preparation failed",problem);runOnUiThread(()->startupFailed("游戏资源准备失败\n"+problem.getMessage()));}
    }
    private void load() {
        pageFinished=false;startupHandler.postDelayed(startupTimeout,90000);
        game.setVisibility(View.VISIBLE); game.loadUrl(endpoint.origin+"/");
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
    private void showError() {
        game.evaluateJavascript("if(window.LocalGame && window.__require) LocalGame.connectionProblem(()=>location.reload(),()=>{});",null);
    }
    @Override public void onBackPressed() {
        game.evaluateJavascript("if(window.LocalGame && LocalGame.confirmExit)LocalGame.confirmExit();else MapleBZHost.exitGame();",null);
    }
    @Override protected void onDestroy() { startupHandler.removeCallbacks(startupTimeout);if(accounts!=null)accounts.destroy();if(game!=null){game.stopLoading();game.destroy();} super.onDestroy(); }
}

