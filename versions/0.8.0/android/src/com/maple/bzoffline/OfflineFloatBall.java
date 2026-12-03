package com.maple.bzoffline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.provider.Settings;
import android.view.*;
import android.widget.*;

/** System overlay permission, lifecycle and game/management actions stay out of game rules. */
final class OfflineFloatBall {
    interface Actions { void perform(String action); }
    private final Activity activity;
    private final Actions actions;
    private final WindowManager windows;
    private final SharedPreferences preferences;
    private LinearLayout root,panel;
    private WindowManager.LayoutParams position;
    private boolean foreground,ready,attached,dragging;
    private boolean right=true;
    private float downX,downY;
    private int initialX,initialY;

    OfflineFloatBall(Activity activity,Actions actions){
        this.activity=activity;this.actions=actions;
        windows=(WindowManager)activity.getSystemService(Activity.WINDOW_SERVICE);
        preferences=activity.getSharedPreferences("offline-floating",0);
    }
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    boolean permitted(){return Settings.canDrawOverlays(activity);}
    boolean visible(){return attached;}
    void firstLoad(){
        if(preferences.getBoolean("permissionAsked",false))return;
        preferences.edit().putBoolean("permissionAsked",true).apply();
        if(!permitted())explainPermission();
    }
    private void explainPermission(){
        new AlertDialog.Builder(activity).setTitle("开启悬浮球")
            .setMessage("请允许“显示在其他应用上层”，用于悬浮球切换游戏和本地管理。暂不开启也可使用顶部按钮，离线游戏不受影响。")
            .setPositiveButton("去授权",(dialog,which)->openPermission())
            .setNegativeButton("暂不开启",null).show();
    }
    private void openPermission(){
        try{activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:"+activity.getPackageName())),2001);}
        catch(Exception unsupported){Toast.makeText(activity,"请在系统应用设置中允许悬浮窗权限",Toast.LENGTH_LONG).show();}
    }
    void settings(){
        if(!permitted()){explainPermission();return;}
        final boolean enabled=preferences.getBoolean("enabled",true);
        new AlertDialog.Builder(activity).setTitle("悬浮球")
            .setItems(new String[]{enabled?"隐藏悬浮球":"显示悬浮球","系统权限设置"},(dialog,item)->{
                if(item==0)setVisible(!enabled);else openPermission();
            }).show();
    }
    void setVisible(boolean enabled){
        preferences.edit().putBoolean("enabled",enabled).apply();
        if(enabled&&!permitted()){explainPermission();return;}refresh();
    }
    void resume(){foreground=true;refresh();}
    void pause(){foreground=false;detach();}
    void ready(){ready=true;refresh();}
    void destroy(){foreground=false;detach();}

    private GradientDrawable background(int color,int radius){
        GradientDrawable result=new GradientDrawable();result.setColor(color);result.setCornerRadius(dp(radius));return result;
    }
    private void build(){
        root=new LinearLayout(activity);root.setOrientation(LinearLayout.VERTICAL);root.setGravity(Gravity.RIGHT);
        TextView ball=new TextView(activity);ball.setText("管");ball.setTextSize(18);ball.setTextColor(Color.WHITE);
        ball.setGravity(Gravity.CENTER);ball.setContentDescription("悬浮球，打开游戏管理菜单");
        ball.setBackground(background(Color.rgb(31,69,121),26));ball.setElevation(dp(5));
        root.addView(ball,new LinearLayout.LayoutParams(dp(48),dp(48)));
        panel=new LinearLayout(activity);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(6),dp(6),dp(6),dp(6));
        panel.setBackground(background(Color.rgb(246,249,254),12));panel.setElevation(dp(5));
        String[][] entries={{"返回游戏","game"},{"本地管理","manage"},{"切换角色","second"},{"重新读档","reload"},{"退出当前账号","logout"},{"隐藏悬浮球","hide"}};
        for(String[] entry:entries){
            Button button=new Button(activity);button.setText(entry[0]);button.setTextSize(13);button.setAllCaps(false);
            panel.addView(button,new LinearLayout.LayoutParams(dp(136),dp(44)));
            button.setOnClickListener(view->{expand(false);if("hide".equals(entry[1]))setVisible(false);else actions.perform(entry[1]);});
        }
        root.addView(panel,new LinearLayout.LayoutParams(dp(148),dp(276)));panel.setVisibility(View.GONE);
        ball.setOnClickListener(view->expand(panel.getVisibility()!=View.VISIBLE));
        ball.setOnTouchListener((view,event)->{
            switch(event.getActionMasked()){
                case MotionEvent.ACTION_DOWN:downX=event.getRawX();downY=event.getRawY();initialX=position.x;initialY=position.y;dragging=false;return true;
                case MotionEvent.ACTION_MOVE:
                    float dx=event.getRawX()-downX,dy=event.getRawY()-downY;
                    if(!dragging&&Math.abs(dx)+Math.abs(dy)>dp(8)){expand(false);initialX=position.x;initialY=position.y;dragging=true;}
                    if(dragging){position.x=initialX+(int)dx;position.y=initialY+(int)dy;clamp();}return true;
                case MotionEvent.ACTION_UP:
                    if(!dragging)view.performClick();else{position.x=position.x+dp(24)>width()/2?width()-dp(48):0;clamp();}return true;
                case MotionEvent.ACTION_CANCEL:expand(false);return true;
                default:return true;
            }
        });
    }
    private int width(){return activity.getResources().getDisplayMetrics().widthPixels;}
    private void expand(boolean expanded){
        if(!attached)return;
        int ballX=position.x+(right?Math.max(0,position.width-dp(48)):0);
        right=ballX+dp(24)>width()/2;root.setGravity(right?Gravity.RIGHT:Gravity.LEFT);
        panel.setVisibility(expanded?View.VISIBLE:View.GONE);
        position.width=expanded?dp(148):dp(48);position.height=expanded?dp(324):dp(48);
        position.x=right?ballX+dp(48)-position.width:ballX;
        clamp();
    }
    private void clamp(){
        if(!attached)return;
        int height=activity.getResources().getDisplayMetrics().heightPixels;
        int ownWidth=panel.getVisibility()==View.VISIBLE?dp(148):dp(48);
        int ownHeight=panel.getVisibility()==View.VISIBLE?dp(324):dp(48);
        position.width=ownWidth;position.height=ownHeight;
        position.x=Math.max(0,Math.min(Math.max(0,width()-ownWidth),position.x));
        position.y=Math.max(dp(24),Math.min(Math.max(dp(24),height-ownHeight-dp(24)),position.y));
        try{windows.updateViewLayout(root,position);}catch(IllegalArgumentException gone){attached=false;}
    }
    private void refresh(){
        if(!foreground||!ready||!permitted()||!preferences.getBoolean("enabled",true)){detach();return;}
        if(attached)return;if(root==null)build();
        position=new WindowManager.LayoutParams(dp(48),dp(48),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT);
        right=true;root.setGravity(Gravity.RIGHT);position.gravity=Gravity.TOP|Gravity.LEFT;position.x=Math.max(0,width()-dp(48));position.y=dp(180);
        try{windows.addView(root,position);attached=true;}catch(SecurityException denied){attached=false;}
    }
    private void detach(){if(attached){try{windows.removeView(root);}catch(IllegalArgumentException ignored){}attached=false;}if(panel!=null)panel.setVisibility(View.GONE);}
}
