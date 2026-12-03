package com.maple.bzonline;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ArrayAdapter;
import android.widget.ListPopupWindow;
import android.widget.Toast;
import android.text.Editable;
import android.text.TextWatcher;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Original SDK account controls and artwork, connected to this server's session API. */
final class OfficialAccountUI {
    private final Activity activity;
    private final WebView game;
    private final FrameLayout host;
    private final OfficialFloatMenu floating;
    private Dialog login;
    private Button submit;
    private EditText account,password;
    private View historyButton;
    private ListPopupWindow historyPopup;
    private final LinkedHashMap<String,Boolean> savedAccounts=new LinkedHashMap<>();

    OfficialAccountUI(Activity activity,WebView game,FrameLayout host){
        this.activity=activity;this.game=game;this.host=host;
        floating=new OfficialFloatMenu(activity,game,host);
    }
    void ready(){floating.ready();}
    boolean floatingVisible(){return floating.isVisible();}
    void setFloatingVisible(boolean visible){floating.setVisible(visible);}
    private boolean remembered(){return Boolean.TRUE.equals(savedAccounts.get(account.getText().toString().trim()));}
    private void updatePasswordHint(){password.setHint(remembered()?"已保存登录信息":"请输入密码");}
    void showLogin(String initial,String history){
        floating.suspend();
        if(login!=null&&login.isShowing())return;
        savedAccounts.clear();
        try{JSONArray rows=new JSONArray(history);for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);savedAccounts.put(row.getString("account"),row.getBoolean("remembered"));}}
        catch(JSONException error){throw new IllegalArgumentException("Invalid saved account list",error);}
        login=new Dialog(activity);login.requestWindowFeature(Window.FEATURE_NO_TITLE);login.setContentView(R.layout.official_account_login);login.setCancelable(false);
        Window window=login.getWindow();window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        account=login.findViewById(R.id.official_account);password=login.findViewById(R.id.official_password);submit=login.findViewById(R.id.official_login);historyButton=login.findViewById(R.id.official_account_history);
        account.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){}
            public void afterTextChanged(Editable text){password.setText("");updatePasswordHint();}
        });
        account.setText(initial.isEmpty()?activity.getPreferences(0).getString("lastAccount",""):initial);
        historyButton.setVisibility(savedAccounts.isEmpty()?View.GONE:View.VISIBLE);
        historyButton.setOnClickListener(view->{
            historyPopup=new ListPopupWindow(activity);ArrayList<String> names=new ArrayList<>(savedAccounts.keySet());
            historyPopup.setAdapter(new ArrayAdapter<>(activity,R.layout.official_account_history_item,names));historyPopup.setAnchorView(account);
            historyPopup.setWidth(account.getWidth());historyPopup.setBackgroundDrawable(activity.getDrawable(R.drawable.official_account_input));historyPopup.setModal(true);
            historyPopup.setInputMethodMode(ListPopupWindow.INPUT_METHOD_NOT_NEEDED);
            historyPopup.setOnItemClickListener((parent,row,position,id)->{account.setText(names.get(position));historyPopup.dismiss();});historyPopup.show();
        });
        submit.setOnClickListener(view->{
            String name=account.getText().toString().trim(),secret=password.getText().toString();
            if(name.isEmpty()||secret.isEmpty()&&!remembered()){Toast.makeText(activity,"请输入账号和密码",Toast.LENGTH_SHORT).show();return;}
            submit.setEnabled(false);account.setEnabled(false);password.setEnabled(false);historyButton.setEnabled(false);
            game.evaluateJavascript("window.MapleBZSubmitLogin("+JSONObject.quote(name)+","+JSONObject.quote(secret)+")",null);
        });
        window.setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,WindowManager.LayoutParams.FLAG_FULLSCREEN);
        login.show();window.setLayout(-1,-1);
    }
    void loginFinished(String error,boolean remembered){
        if(error.isEmpty()){if(login!=null){activity.getPreferences(0).edit().putString("lastAccount",account.getText().toString().trim()).apply();password.setText("");login.dismiss();login=null;}}
        else{String name=account.getText().toString().trim();if(savedAccounts.containsKey(name))savedAccounts.put(name,remembered);updatePasswordHint();submit.setEnabled(true);account.setEnabled(true);password.setEnabled(true);historyButton.setEnabled(true);Toast.makeText(activity,error,Toast.LENGTH_LONG).show();}
    }
    void destroy(){floating.destroy();if(historyPopup!=null)historyPopup.dismiss();if(login!=null)login.dismiss();}
}
