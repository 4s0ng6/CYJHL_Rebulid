package com.maple.bzoffline;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.TextView;
import android.widget.FrameLayout;
import android.widget.Toast;

/** Original SDK artwork, with edge docking and a recoverable hidden state. */
final class OfficialFloatMenu {
    private final Activity activity;
    private final FrameLayout host;
    private final View floating,menu;
    private final TextView manage,account,role,reload;
    private boolean playing;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private volatile boolean hidden;
    private boolean suspended=true,right,dragging,longPressed;
    private float downX,downY,startX,startY;
    private final Runnable foldTask=()->dock(true);
    private final Runnable hideTask;

    OfficialFloatMenu(MainActivity activity,FrameLayout host){
        this.activity=activity;this.host=host;
        hideTask=()->{longPressed=true;setVisible(false);Toast.makeText(activity,"悬浮球已隐藏，可在联网菜单的功能页恢复显示",Toast.LENGTH_SHORT).show();};
        hidden=activity.getPreferences(0).getBoolean("floatingHidden",false);
        floating=activity.getLayoutInflater().inflate(R.layout.official_float_menu,host,false);
        menu=floating.findViewById(R.id.float_actions);
        manage=menu.findViewById(R.id.manage_server);
        account=menu.findViewById(R.id.official_switch_account);
        role=menu.findViewById(R.id.switch_role);
        reload=menu.findViewById(R.id.reload_role);
        FrameLayout.LayoutParams position=new FrameLayout.LayoutParams(-2,dp(50),Gravity.TOP|Gravity.LEFT);
        position.topMargin=dp(160);host.addView(floating,position);floating.setVisibility(View.GONE);
        floating.findViewById(R.id.official_float_ball).setOnTouchListener(this::onTouch);
        manage.setOnClickListener(v->{close();activity.toggleManagement();});
        account.setOnClickListener(v->{close();activity.switchAccount();});
        role.setOnClickListener(v->{close();activity.switchRole();});
        reload.setOnClickListener(v->{close();activity.reloadRole();});
        host.addOnLayoutChangeListener((view,l,t,r,b,ol,ot,or,ob)->{
            if((r-l!=or-ol||b-t!=ob-ot)&&!suspended&&(!playing||!hidden)){menu.setVisibility(View.GONE);dock(false);scheduleFold();}
        });
    }
    void page(boolean managing,boolean signedIn,boolean ready,boolean second){
        playing=!managing&&ready;
        manage.setText(managing?"返回游戏":"服务端管理");
        account.setVisibility(!managing&&signedIn?View.VISIBLE:View.GONE);
        reload.setVisibility(playing?View.VISIBLE:View.GONE);
        role.setVisibility(managing?View.GONE:View.VISIBLE);
        role.setText(second?"第一角色":"第二角色");
        // Management stays reachable on the login screen even after a long press in-game.
        ready();
    }
    boolean close(){
        if(menu.getVisibility()!=View.VISIBLE)return false;
        dock(false);scheduleFold();return true;
    }
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    boolean isVisible(){return !hidden;}
    void setVisible(boolean visible){
        hidden=!visible;activity.getPreferences(0).edit().putBoolean("floatingHidden",hidden).apply();
        handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);menu.setVisibility(View.GONE);
        floating.setVisibility((!playing||!hidden)&&!suspended?View.VISIBLE:View.GONE);
        if((!playing||!hidden)&&!suspended){dock(false);scheduleFold();}
    }
    void ready(){suspended=false;handler.removeCallbacks(hideTask);handler.removeCallbacks(foldTask);menu.setVisibility(View.GONE);floating.setVisibility(playing&&hidden?View.GONE:View.VISIBLE);if(!playing||!hidden){dock(false);scheduleFold();}}
    void suspend(){suspended=true;handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);menu.setVisibility(View.GONE);floating.setVisibility(View.GONE);}
    private void scheduleFold(){handler.removeCallbacks(foldTask);handler.postDelayed(foldTask,3000);}
    private void dock(boolean folded){
        if((playing&&hidden)||suspended||host.getWidth()==0)return;
        menu.setVisibility(View.GONE);
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        position.width=dp(50);
        position.leftMargin=right?host.getWidth()-dp(folded?25:50):dp(folded?-25:0);
        position.topMargin=Math.max(0,Math.min(host.getHeight()-dp(50),position.topMargin));
        floating.setLayoutDirection(right?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        floating.setAlpha(folded?.55f:1f);floating.setLayoutParams(position);
    }
    private void toggleMenu(){
        if(menu.getVisibility()==View.VISIBLE){menu.setVisibility(View.GONE);dock(false);scheduleFold();return;}
        floating.setAlpha(1f);floating.setLayoutDirection(right?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        menu.setVisibility(View.VISIBLE);
        int width=host.getWidth();
        floating.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.AT_MOST),
            View.MeasureSpec.makeMeasureSpec(dp(50),View.MeasureSpec.EXACTLY));
        position.width=floating.getMeasuredWidth();
        position.leftMargin=right?Math.max(0,width-position.width):0;
        floating.setLayoutParams(position);
    }
    private boolean onTouch(View view,MotionEvent event){
        FrameLayout.LayoutParams position=(FrameLayout.LayoutParams)floating.getLayoutParams();
        switch(event.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                handler.removeCallbacks(foldTask);handler.removeCallbacks(hideTask);
                downX=event.getRawX();downY=event.getRawY();startX=position.leftMargin;startY=position.topMargin;
                dragging=longPressed=false;if(playing)handler.postDelayed(hideTask,600);return true;
            case MotionEvent.ACTION_MOVE:
                float dx=event.getRawX()-downX,dy=event.getRawY()-downY;
                if(!dragging&&Math.abs(dx)+Math.abs(dy)>dp(8)){
                    dragging=true;handler.removeCallbacks(hideTask);
                    if(right&&menu.getVisibility()==View.VISIBLE)startX+=menu.getWidth();
                    menu.setVisibility(View.GONE);position.width=dp(50);floating.setAlpha(1f);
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
