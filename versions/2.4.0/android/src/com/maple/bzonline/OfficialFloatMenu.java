package com.maple.bzonline;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;

/** Original SDK artwork, with edge docking and a recoverable hidden state. */
final class OfficialFloatMenu {
    private final Activity activity;
    private final FrameLayout host;
    private final View floating,menu;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private volatile boolean hidden;
    private boolean suspended=true,right,dragging,longPressed;
    private float downX,downY,startX,startY;
    private final Runnable foldTask=()->dock(true);
    private final Runnable hideTask;

    OfficialFloatMenu(Activity activity,WebView game,FrameLayout host){
        this.activity=activity;this.host=host;
        hideTask=()->{longPressed=true;setVisible(false);Toast.makeText(activity,"悬浮球已隐藏，可在联网菜单的功能页恢复显示",Toast.LENGTH_SHORT).show();};
        hidden=activity.getPreferences(0).getBoolean("floatingHidden",false);
        floating=activity.getLayoutInflater().inflate(R.layout.official_float_menu,host,false);
        menu=floating.findViewById(R.id.official_switch_account);
        FrameLayout.LayoutParams position=new FrameLayout.LayoutParams(-2,dp(50),Gravity.TOP|Gravity.LEFT);
        position.topMargin=dp(160);host.addView(floating,position);floating.setVisibility(View.GONE);
        floating.findViewById(R.id.official_float_ball).setOnTouchListener(this::onTouch);
        menu.setOnClickListener(view->{suspend();game.evaluateJavascript("window.LocalGame.logout()",null);});
        game.setOnTouchListener((view,event)->{
            if(event.getActionMasked()==MotionEvent.ACTION_DOWN&&menu.getVisibility()==View.VISIBLE){
                menu.setVisibility(View.GONE);dock(false);scheduleFold();
            }
            return false;
        });
        host.addOnLayoutChangeListener((view,l,t,r,b,ol,ot,or,ob)->{
            if((r-l!=or-ol||b-t!=ob-ot)&&!suspended&&!hidden){menu.setVisibility(View.GONE);dock(false);scheduleFold();}
        });
    }
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    boolean isVisible(){return !hidden;}
    void setVisible(boolean visible){
        hidden=!visible;activity.getPreferences(0).edit().putBoolean("floatingHidden",hidden).apply();
        handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);menu.setVisibility(View.GONE);
        floating.setVisibility(!hidden&&!suspended?View.VISIBLE:View.GONE);
        if(!hidden&&!suspended){dock(false);scheduleFold();}
    }
    void ready(){suspended=false;floating.setVisibility(hidden?View.GONE:View.VISIBLE);if(!hidden){dock(false);scheduleFold();}}
    void suspend(){suspended=true;handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);menu.setVisibility(View.GONE);floating.setVisibility(View.GONE);}
    private void scheduleFold(){handler.removeCallbacks(foldTask);handler.postDelayed(foldTask,3000);}
    private void dock(boolean folded){
        if(hidden||suspended||host.getWidth()==0)return;
        menu.setVisibility(View.GONE);
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        position.leftMargin=right?host.getWidth()-dp(folded?25:50):dp(folded?-25:0);
        position.topMargin=Math.max(0,Math.min(host.getHeight()-dp(50),position.topMargin));
        floating.setLayoutDirection(right?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        floating.setAlpha(folded?.55f:1f);floating.setLayoutParams(position);
    }
    private void toggleMenu(){
        if(menu.getVisibility()==View.VISIBLE){menu.setVisibility(View.GONE);dock(false);scheduleFold();return;}
        floating.setAlpha(1f);floating.setLayoutDirection(right?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        position.leftMargin=right?Math.max(0,host.getWidth()-dp(120)):0;
        floating.setLayoutParams(position);menu.setVisibility(View.VISIBLE);
    }
    private boolean onTouch(View view,MotionEvent event){
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        switch(event.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);
                downX=event.getRawX();downY=event.getRawY();startX=position.leftMargin;startY=position.topMargin;
                dragging=longPressed=false;handler.postDelayed(hideTask,600);return true;
            case MotionEvent.ACTION_MOVE:
                float dx=event.getRawX()-downX,dy=event.getRawY()-downY;
                if(!dragging&&Math.abs(dx)+Math.abs(dy)>dp(8)){
                    dragging=true;handler.removeCallbacks(hideTask);
                    if(right&&menu.getVisibility()==View.VISIBLE)startX+=dp(70);
                    menu.setVisibility(View.GONE);floating.setAlpha(1f);
                }
                if(dragging&&!longPressed){
                    position.leftMargin=Math.max(0,Math.min(host.getWidth()-dp(50),(int)(startX+dx)));
                    position.topMargin=Math.max(0,Math.min(host.getHeight()-dp(50),(int)(startY+dy)));
                    floating.setLayoutParams(position);
                }
                return true;
            case MotionEvent.ACTION_UP:
                handler.removeCallbacks(hideTask);
                if(longPressed)return true;
                if(dragging){right=position.leftMargin+dp(25)>host.getWidth()/2;dock(false);scheduleFold();}
                else toggleMenu();
                return true;
            case MotionEvent.ACTION_CANCEL:
                handler.removeCallbacks(hideTask);menu.setVisibility(View.GONE);dock(false);scheduleFold();return true;
            default:return true;
        }
    }
    void destroy(){handler.removeCallbacksAndMessages(null);}
}
