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
import java.security.MessageDigest;
import java.util.zip.*;

public final class MainActivity extends Activity {
    private static final String BASE="http://127.0.0.1:18766";
    private static volatile boolean nodeStarted=false;
    private static volatile String nodeError=null;
    private LinearLayout layout;
    private FrameLayout content;
    private TextView progress;
    private WebView game,second,manager,activeGame;
    private OfflineFloatBall floating;
    private ValueCallback<android.net.Uri[]> pendingFiles;
    private String pendingBackup;
    private WebView backupOwner;
    private static final int SELECT_BACKUP=1001, SAVE_BACKUP=1002;
    private boolean leaving=false,recoveringRenderer=false;
    public static native int startNode(String root,String saves);
    // Retained testing entry, enabled in debuggable packages at the user's request.
    @Override protected void onNewIntent(android.content.Intent intent){super.onNewIntent(intent);if((getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)==0)return;
        String action=intent.getStringExtra("qaNative");if("accounts".equals(action))openManagement(false);else if("attributes".equals(action))openManagement(true);else if("management".equals(action))openManagementPath("/manage?role=");else if("game".equals(action))showGame();else if("second".equals(action))switchRole();
        String encoded=intent.getStringExtra("qaScript64");if(encoded!=null){String script=new String(android.util.Base64.decode(encoded,android.util.Base64.DEFAULT),java.nio.charset.StandardCharsets.UTF_8);String name=intent.getStringExtra("qaTarget");WebView target="manager".equals(name)?manager:"main".equals(name)?game:"second".equals(name)?second:activeGame;if(target==null)return;target.evaluateJavascript(script,value->{try(FileOutputStream out=new FileOutputStream(new File(getFilesDir(),"qa-result.json"))){out.write(value.getBytes("UTF-8"));}catch(Exception e){android.util.Log.e("MapleBZ","QA result",e);}});}
    }

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setBackgroundColor(Color.rgb(247,242,229));layout.setFitsSystemWindows(true);
        LinearLayout bar=new LinearLayout(this);bar.setPadding(4,2,4,2);
        addButton(bar,"游戏",v->showGame());addButton(bar,"管理",v->openManagementPath("/manage?role="));
        Button more=new Button(this);more.setText("⋮");more.setContentDescription("更多菜单");more.setMinWidth(0);more.setMinimumWidth(0);bar.addView(more,new LinearLayout.LayoutParams(dp(48),dp(48)));more.setOnClickListener(this::showMore);
        layout.addView(bar,new LinearLayout.LayoutParams(-1,dp(56)));content=new FrameLayout(this);layout.addView(content,new LinearLayout.LayoutParams(-1,0,1));setContentView(layout);
        if(android.os.Build.VERSION.SDK_INT>=30)layout.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(i.left,i.top,i.right,i.bottom);return insets;});
        progress=new TextView(this);progress.setTextSize(17);progress.setGravity(Gravity.CENTER);progress.setPadding(24,24,24,24);content.addView(progress,new FrameLayout.LayoutParams(-1,-1));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        floating=new OfflineFloatBall(this,this::floatingAction);
        floating.firstLoad();
        new Thread(this::prepare,"offline-bootstrap").start();
    }
    @Override protected void onResume(){super.onResume();if(floating!=null)floating.resume();}
    @Override protected void onPause(){if(floating!=null)floating.pause();super.onPause();}
    private void floatingAction(String action){
        if("game".equals(action))showGame();else if("manage".equals(action))openManagementPath("/manage?role=");
        else if("second".equals(action))switchRole();else if("reload".equals(action)&&activeGame!=null)activeGame.evaluateJavascript("window.LocalGame?.reloadRole?.()",null);
        else if("logout".equals(action)&&activeGame!=null)activeGame.evaluateJavascript("document.getElementById('logout-game')?.click()",null);
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private void addButton(LinearLayout bar,String text,View.OnClickListener click){Button b=new Button(this);b.setText(text);b.setTextSize(13);b.setMinWidth(0);b.setMinimumWidth(0);b.setPadding(2,0,2,0);b.setOnClickListener(click);bar.addView(b,new LinearLayout.LayoutParams(0,dp(48),1));}
    private void status(String text){runOnUiThread(()->progress.setText(text));}
    private void prepare(){try{
        File runtime=LocalResources.prepare(this,this::status);
        // Preserve the existing offline save directory across the in-place update.
        File saves=new File(getFilesDir(),"saves-0.6.0");saves.mkdirs();
        status("正在启动手机内的本地服务…");
        synchronized(MainActivity.class){if(!nodeStarted){new File(saves,"startup-error.log").delete();nodeStarted=true;System.loadLibrary("node");System.loadLibrary("bznode");new Thread(()->{try{int code=startNode(runtime.getAbsolutePath(),saves.getAbsolutePath());nodeError="本地运行库已退出："+code;}catch(Throwable e){nodeError=e.toString();}},"node-server").start();}}
        boolean ready=false;for(int i=0;i<600&&!leaving;i++){if(nodeError!=null)throw new IOException(nodeError);File startupError=new File(saves,"startup-error.log");if(startupError.exists()){try(InputStream in=new FileInputStream(startupError)){throw new IOException(readText(in));}}try{HttpURLConnection c=(HttpURLConnection)new URL(BASE+"/api/health").openConnection();c.setConnectTimeout(500);c.setReadTimeout(500);ready=c.getResponseCode()==200;c.disconnect();if(ready)break;}catch(IOException ignored){}Thread.sleep(200);}
        if(!ready)throw new IOException("本地服务启动超时，可在重新打开应用后重试。");
        runOnUiThread(()->{if(leaving)return;content.removeView(progress);game=createWebView();activeGame=game;content.addView(game,new FrameLayout.LayoutParams(-1,-1));game.clearCache(true);game.loadUrl(BASE+"/");floating.ready();getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});
    }catch(Throwable e){status("启动未完成\n"+e.getMessage()+"\n\n存档与账号保存在应用内部，更新 APK 会保留。\n卸载应用会清除存档。");android.util.Log.e("MapleBZ", "bootstrap",e);}}
    private static String readText(InputStream in)throws IOException{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}
    private boolean local(String value){try{URI u=new URI(value);return "about".equals(u.getScheme())||"data".equals(u.getScheme())||"blob".equals(u.getScheme())||("http".equals(u.getScheme())&&"127.0.0.1".equals(u.getHost())&&u.getPort()==18766);}catch(Exception e){return false;}}
    private WebView createWebView(){WebView w=new WebView(this);WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setUserAgentString(s.getUserAgentString()+" MapleBZOffline/0.8.0");s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMediaPlaybackRequiresUserGesture(false);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setCacheMode(WebSettings.LOAD_DEFAULT);android.webkit.CookieManager.getInstance().setAcceptCookie(true);
        if((getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)WebView.setWebContentsDebuggingEnabled(true);
        w.addJavascriptInterface(new LocalFiles(w),"LocalFiles");
        w.addJavascriptInterface(new Object(){
            @JavascriptInterface public void accountReady(){runOnUiThread(()->floating.ready());}
            @JavascriptInterface public boolean floatingVisible(){return floating.visible();}
            @JavascriptInterface public void setFloatingVisible(boolean visible){runOnUiThread(()->floating.setVisible(visible));}
            @JavascriptInterface public boolean resourcesPreparing(){return false;}
            @JavascriptInterface public int resourceProgress(){return 100;}
        },"MapleBZHost");
        w.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView view,ValueCallback<android.net.Uri[]> callback,FileChooserParams params){if(pendingFiles!=null)pendingFiles.onReceiveValue(null);pendingFiles=callback;android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);intent.setType("application/json");try{startActivityForResult(intent,SELECT_BACKUP);}catch(Exception error){pendingFiles.onReceiveValue(null);pendingFiles=null;}return true;}@Override public boolean onJsAlert(WebView view,String url,String message,JsResult r){new android.app.AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,x)->r.confirm()).setOnCancelListener(d->r.cancel()).show();return true;}@Override public boolean onJsConfirm(WebView view,String url,String message,JsResult r){new android.app.AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,x)->r.confirm()).setNegativeButton("取消",(d,x)->r.cancel()).show();return true;}});
        w.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest r){return !local(r.getUrl().toString());}@Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){if(local(r.getUrl().toString()))return null;return new WebResourceResponse("text/plain","UTF-8",403,"Offline mode",null,new ByteArrayInputStream(new byte[0]));}@Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){android.util.Log.e("MapleBZ","WebView renderer exited");recoverRenderer();return true;}});
        return w;
    }
    public final class LocalFiles {
        private final WebView owner;
        LocalFiles(WebView owner){this.owner=owner;}
        @JavascriptInterface public void saveBackup(String data){
            if(data==null||data.length()>64*1024*1024)return;
            runOnUiThread(()->{
                if(pendingBackup!=null)return;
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
        if(owner!=null)owner.evaluateJavascript("window.dispatchEvent(new CustomEvent('local-backup-saved',{detail:"+result.toString()+"}))",null);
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
    private void showGame(){if(activeGame==null)return;if(manager!=null)manager.setVisibility(View.GONE);activeGame.setVisibility(View.VISIBLE);activeGame.bringToFront();}
    private void recoverRenderer(){
        if(recoveringRenderer||leaving)return;recoveringRenderer=true;
        layout.postDelayed(()->{content.removeAllViews();WebView[] views={game,second,manager};game=second=manager=activeGame=null;for(WebView w:views)if(w!=null)w.destroy();if(!leaving){game=createWebView();activeGame=game;content.addView(game,new FrameLayout.LayoutParams(-1,-1));game.loadUrl(BASE+"/");Toast.makeText(this,"绘制进程已恢复。异常退出的账号最多需等待两分钟后重新登录。",Toast.LENGTH_LONG).show();}recoveringRenderer=false;},100);
    }
    private void openManagement(boolean attributes){openManagementPath(attributes?"/admin?role=":"/accounts?role=");}
    private void openManagementPath(String path){if(activeGame==null){Toast.makeText(this,"正在准备内置资源，请稍候",Toast.LENGTH_SHORT).show();return;}activeGame.evaluateJavascript("JSON.stringify({role:String(window.LocalGame?.roleID||1),server:String(window.LocalGame?.serverID||1)})",value->{String id="1",server="1";try{JSONObject selected=new JSONObject((String)new org.json.JSONTokener(value).nextValue());if(selected.optString("role").matches("[1-9][0-9]*"))id=selected.getString("role");if(selected.optString("server").matches("[1-9][0-9]*"))server=selected.getString("server");}catch(Exception ignored){}if(manager==null){manager=createWebView();content.addView(manager,new FrameLayout.LayoutParams(-1,-1));}activeGame.setVisibility(View.INVISIBLE);manager.setVisibility(View.VISIBLE);manager.bringToFront();manager.loadUrl(BASE+path+id+"&server="+server);});}
    private void switchRole(){if(game==null)return;if(second==null){second=createWebView();content.addView(second,new FrameLayout.LayoutParams(-1,-1));second.loadUrl(BASE+"/");}if(manager!=null)manager.setVisibility(View.GONE);activeGame.setVisibility(View.INVISIBLE);activeGame=activeGame==game?second:game;showGame();}
    private void showMore(View anchor){PopupMenu menu=new PopupMenu(this,anchor);menu.getMenu().add(0,1,1,second==null?"打开本地第二角色":"切换本地角色");menu.getMenu().add(0,2,2,"重新读取当前角色");menu.getMenu().add(0,5,3,"退出当前账号");menu.getMenu().add(0,6,4,"悬浮球设置");menu.setOnMenuItemClickListener(item->{if(item.getItemId()==1){switchRole();}else if(item.getItemId()==2&&activeGame!=null)activeGame.evaluateJavascript("window.LocalGame?.reloadRole?.()",null);else if(item.getItemId()==5&&activeGame!=null)activeGame.evaluateJavascript("document.getElementById('logout-game')?.click()",null);else if(item.getItemId()==6)floating.settings();return true;});menu.show();}
    private void release(WebView w){if(w!=null)w.evaluateJavascript("if(window.LocalGame&&LocalGame.sessionID)navigator.sendBeacon('/local/logout',JSON.stringify({roleID:LocalGame.roleID,sessionID:LocalGame.sessionID}));",null);}
    private void exitGame(){release(game);release(second);leaving=true;layout.postDelayed(this::finish,150);}
    @Override public void onBackPressed(){if(manager!=null&&manager.getVisibility()==View.VISIBLE)showGame();else exitGame();}
    @Override protected void onDestroy(){leaving=true;if(floating!=null)floating.destroy();release(game);release(second);if(game!=null){game.loadUrl("about:blank");game.destroy();}if(second!=null){second.loadUrl("about:blank");second.destroy();}if(manager!=null)manager.destroy();super.onDestroy();}
}
