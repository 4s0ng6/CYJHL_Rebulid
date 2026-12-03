(function(){
  const key='maplebz.rememberedAccounts.v1';
  function readAccounts(){
    try{const saved=JSON.parse(localStorage.getItem(key)||'{}');return Object.assign(Object.create(null),saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{});}
    catch{return Object.create(null);}
  }
  function writeAccounts(saved,lastAccount){
    try{localStorage.setItem(key,JSON.stringify(saved));if(lastAccount)localStorage.setItem('maplebz.lastAccount',lastAccount);}
    catch(error){console.warn('登录信息未保存：'+error.message);}
  }
  async function login(fetcher,account,password,saved){
    const token=password?'':saved[account]?.token;
    if(!password&&!token)throw Error('请输入密码');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetcher('/local/account-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account,...(token?{rememberToken:token}:{password}),remember:true}),signal:controller.signal});
      const data=await response.json();
      if(!response.ok){
        if(response.status===401&&token){delete saved[account].token;writeAccounts(saved);throw Error('登录信息已失效，请重新输入密码');}
        throw Error(data.error||'登录失败');
      }
      saved[data.account]={token:data.rememberToken||token,at:Date.now()};writeAccounts(saved,data.account);
      return data;
    }catch(error){if(error.name==='AbortError')throw Error('连接超时，请重试');throw error;}
    finally{clearTimeout(timer);}
  }
  window.MapleBZLogin=function(initial,fetcher){return new Promise(resolve=>{
    const host=window.MapleBZHost,saved=readAccounts(),names=Object.keys(saved).sort((a,b)=>(saved[b]?.at||0)-(saved[a]?.at||0));
    initial=initial||names[0]||localStorage.getItem('maplebz.lastAccount')||'';
    if(host?.showAccountLogin){
      window.MapleBZSubmitLogin=async(account,password)=>{
        try{const data=await login(fetcher,account,password,saved);host.accountLoginFinished('',true);delete window.MapleBZSubmitLogin;resolve(data);}
        catch(error){host.accountLoginFinished(error.message,!!saved[account]?.token);}
      };
      host.showAccountLogin(initial,JSON.stringify(names.map(account=>({account,remembered:!!saved[account]?.token}))));return;
    }
    // Browser entry mirrors the retained SDK account/password controls and artwork.
    const overlay=document.createElement('div');overlay.id='account-login';
    overlay.innerHTML='<form id="login-form"><img class="sdk-title" src="/assets/account-ui/official_login_title.png" alt="暴走英雄坛账号登录"><label><img src="/assets/account-ui/official_account_icon.png" alt=""><input id="login-account" autocomplete="username" required maxlength="32" placeholder="请输入账号"><button id="login-history" type="button" aria-label="选择已登录账号" aria-expanded="false"><img src="/assets/account-ui/official_account_dropdown.png" alt=""></button><div id="login-accounts" role="listbox" aria-label="已登录账号" hidden></div></label><label><img src="/assets/account-ui/official_password_icon.png" alt=""><input id="login-password" type="password" autocomplete="current-password" maxlength="128" placeholder="请输入密码"></label><button id="login-submit" type="submit">登录</button><p id="login-error" role="alert"></p></form>';
    const css=document.createElement('style');css.textContent='#account-login{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:#0007}#login-form{display:flex;flex-direction:column;gap:0;width:min(360px,calc(100vw - 32px));box-sizing:border-box;padding:15px 30px 20px;background:#f1f1f1 url(/assets/account-ui/official_login_background.png) center/100% 100%;border:0;border-radius:12px;box-shadow:none;font:13px sans-serif}#login-form .sdk-title{width:155px;height:40px;object-fit:contain;align-self:center;margin:0 0 20px}#login-form label{position:relative;margin:5px 0;display:block}#login-form label img{position:absolute;left:10px;top:11px;width:20px;height:20px;object-fit:contain}#login-form input{box-sizing:border-box;width:100%;min-height:42px;padding:10px 10px 10px 35px;border:1px solid #bbb;border-radius:3px;background:white;color:#333;font:13px sans-serif}#login-form button{height:40px;min-height:40px;margin:15px 0;padding:0;border:0;border-radius:0;background:#21b15f;color:white;font:13px sans-serif}#login-error{margin:0;color:#b22;font:13px sans-serif;min-height:0}';
    overlay.append(css);document.body.append(overlay);
    css.textContent+='#login-form #login-account{padding-right:42px}#login-form #login-history{position:absolute;right:0;top:0;width:40px;height:42px;margin:0;background:transparent}#login-form #login-history img{position:static;width:16px;height:16px}#login-form #login-accounts{position:absolute;left:0;right:0;top:100%;max-height:200px;overflow:auto;z-index:1;border:1px solid #bbb;background:#f1f1f1}#login-form #login-accounts button{display:block;width:100%;height:40px;margin:0;padding-left:35px;background:transparent;color:#333;text-align:left}#login-form #login-accounts button:hover,#login-form #login-accounts button:focus{background:#ddd}';
    const account=overlay.querySelector('#login-account'),password=overlay.querySelector('#login-password'),button=overlay.querySelector('#login-submit'),error=overlay.querySelector('#login-error'),history=overlay.querySelector('#login-history'),list=overlay.querySelector('#login-accounts');
    function closeList(){list.hidden=true;history.setAttribute('aria-expanded','false');}
    function select(){password.value='';password.placeholder=saved[account.value.trim()]?.token?'已保存登录信息':'请输入密码';error.textContent='';closeList();}
    function renderList(){
      list.replaceChildren();history.hidden=!names.length;
      for(const name of names){const row=document.createElement('button');row.type='button';row.setAttribute('role','option');row.textContent=name;row.onclick=()=>{account.value=name;select();};list.append(row);}
    }
    account.value=initial;account.oninput=select;renderList();select();
    history.onclick=()=>{list.hidden=!list.hidden;history.setAttribute('aria-expanded',String(!list.hidden));};
    overlay.addEventListener('click',event=>{if(!event.target.closest('#login-history,#login-accounts'))closeList();});
    overlay.querySelector('form').onsubmit=async event=>{
      event.preventDefault();if(button.disabled)return;button.disabled=account.disabled=password.disabled=history.disabled=true;error.textContent='';closeList();
      try{const data=await login(fetcher,account.value.trim(),password.value,saved);password.value='';overlay.remove();resolve(data);}
      catch(problem){error.textContent=problem.message;password.placeholder=saved[account.value.trim()]?.token?'已保存登录信息':'请输入密码';}
      finally{button.disabled=account.disabled=password.disabled=history.disabled=false;}
    };
  });};
})();
