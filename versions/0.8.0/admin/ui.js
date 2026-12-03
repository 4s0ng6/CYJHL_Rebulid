(function () {
  'use strict';
  const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
  const state={server:1,servers:[],authorized:false,pendingWrites:0};
  function el(tag,attributes={},text){const node=document.createElement(tag);for(const [key,value]of Object.entries(attributes)){if(key==='class')node.className=value;else node.setAttribute(key,String(value));}if(text!==undefined)node.textContent=text;return node;}
  function status(target,message,error=false){const node=typeof target==='string'?$(target):target;if(!node)return;node.textContent=message||'';node.classList.toggle('error',error);}
  async function api(path,options={}){
    const headers={'Accept':'application/json',...options.headers},method=options.method||(options.data===undefined?'GET':'POST');
    if(options.data!==undefined)headers['Content-Type']='application/json';
    if(!/^\/api\/(?:servers|notices|tournament|admin|data)(?:\/|$)/.test(path))headers['X-Local-Server']=String(options.server||state.server);
    if(options.role)headers['X-Local-Role']=String(options.role);
    const writing=!['GET','HEAD'].includes(method);if(writing)state.pendingWrites++;
    try{
    let response;try{response=await fetch(path,{method,headers,credentials:'same-origin',cache:'no-store',...(options.data===undefined?{}:{body:JSON.stringify(options.data)})});}catch{throw Error('连接失败，请检查网络后刷新；提交结果未确认时请先核对数据。');}
    let data;try{data=await response.json();}catch{throw Error('服务未返回有效数据（HTTP '+response.status+'），请检查访问地址。');}
    if(!response.ok){const error=Error(data.error||'请求失败（HTTP '+response.status+'）');error.status=response.status;throw error;}
    return data;
    }finally{if(writing)state.pendingWrites--;}
  }
  window.addEventListener('beforeunload',event=>{if(state.pendingWrites){event.preventDefault();event.returnValue='';}});
  function lock(host){const controls=[...host.querySelectorAll('input,select,textarea,button')].map(node=>[node,node.disabled]);for(const [node]of controls)node.disabled=true;return()=>{for(const [node,disabled]of controls)node.disabled=disabled;};}
  async function run(button,target,action){if(button?.disabled)return;if(button){button.disabled=true;button.setAttribute('aria-busy','true');}try{return await action();}catch(error){status(target,error.message,true);return null;}finally{if(button){button.disabled=false;button.removeAttribute('aria-busy');}}}
  const navigation=[['manage','管理概览','01'],['admin','角色与培养','02'],['accounts','账号与存档','03'],['items','物品与飞鸽','04'],['notices','全服公告','05'],['tournament','武林大会','06']];
  const page=document.body.dataset.page;
  function mount(){
    const sidebar=el('aside',{class:'sidebar'}),brand=el('a',{class:'brand',href:'/manage'},'暴走英雄坛');brand.append(el('span',{},'江湖管理工作台'));sidebar.append(brand);
    const nav=el('nav',{class:'side-nav','aria-label':'管理模块'});
    for(const [path,title,index]of navigation){const a=el('a',{href:'/'+path,'data-nav':path},'');if(page===path)a.setAttribute('aria-current','page');a.append(el('span',{class:'nav-index'},index),el('span',{},title));nav.append(a);}
    sidebar.append(nav);const foot=el('div',{class:'sidebar-footer'});foot.append(el('span',{},'服务端管理 · 操作即时保存'),el('a',{href:'/',target:'_blank',rel:'noopener'},'打开游戏入口 ↗'));sidebar.append(foot);$('#navigation').replaceWith(sidebar);
    const top=$('#topbar');top.className='topbar';const hint=el('div',{class:'topbar-status'});hint.append(el('span',{class:'status-dot'}),el('span',{},['notices','tournament'].includes(page)?'全服管理':'当前服务器'));
    const actions=el('div',{class:'top-actions'}),label=el('label',{class:'server-picker'},'服务器'),select=el('select',{id:'server-select','aria-label':'选择管理服务器'});label.append(select);actions.append(label);const logout=el('button',{id:'global-logout',class:'text-button',type:'button',hidden:true},'退出登录');actions.append(logout);top.append(hint,actions);
    logout.onclick=()=>run(logout,'#page-status',async()=>{await api('/api/admin/logout',{method:'POST'});location.href='/accounts?server='+state.server;});
  }
  async function servers(){
    const data=await api('/api/servers');state.servers=data.servers||[];state.serverStatusOptions=data.statusOptions||[];
    const requested=Number(new URLSearchParams(location.search).get('server')||sessionStorage.getItem('bz-admin-server')||data.defaultServerId||1);
    state.server=state.servers.some(row=>row.id===requested)?requested:(data.defaultServerId||1);
    const select=$('#server-select');select.replaceChildren(...state.servers.map(row=>new Option(row.name+' · '+row.shortName+' · '+row.statusText,row.id)));select.value=state.server;
    select.onchange=()=>{const next=new URL(location.href);next.searchParams.set('server',select.value);next.searchParams.delete('role');sessionStorage.setItem('bz-admin-server',select.value);location.href=next.pathname+next.search;};
    for(const a of $$('[data-nav]'))a.href='/'+a.dataset.nav+'?server='+state.server;
    return data;
  }
  function loginPanel(){
    let box=$('#admin-login');if(box)return box;
    box=el('section',{id:'admin-login',class:'card login-card',hidden:true});box.innerHTML='<div class="login-mark" aria-hidden="true">管</div><h2>登录管理工作台</h2><p class="help">使用管理账号访问角色、账号及服务器设置。</p><form id="admin-login-form"><label class="field">管理账号<input id="admin-account" name="username" autocomplete="username" value="admin" required></label><label class="field">管理密码<input id="admin-password" name="password" type="password" autocomplete="current-password" required></label><button type="submit">登录工作台</button><p id="login-status" class="status" role="alert"></p></form>';
    const hint=el('p',{class:'help'},'初始管理账号 admin，密码 123456；导入备份后使用其中的管理密码。');box.append(hint);
    $('main').insertBefore(box,$('#page-content'));return box;
  }
  async function requireAdmin(load){
    try{await ready;}catch{return;}const box=loginPanel();const show=()=>{box.hidden=false;$('#page-content').hidden=true;$('#global-logout').hidden=true;$('#admin-password').value='';};
    const enter=async()=>{await load();state.authorized=true;box.hidden=true;$('#page-content').hidden=false;$('#global-logout').hidden=false;};
    $('#admin-login-form').onsubmit=event=>{event.preventDefault();run(event.submitter,'#login-status',async()=>{await api('/api/admin/login',{data:{account:$('#admin-account').value,password:$('#admin-password').value}});$('#admin-password').value='';await enter();const next=AdminModel.safeNext(new URLSearchParams(location.search).get('next'));if(next)location.href=next;});};
    try{if((await api('/api/admin/auth')).admin)await enter();else show();}catch(error){show();status('#login-status',error.message,true);}
  }
  function options(select,rows,label='name',value='id'){select.replaceChildren(...rows.map(row=>new Option(row[label],row[value])));}
  function empty(host,text){host.replaceChildren(el('p',{class:'empty'},text));}
  const date=value=>value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';
  mount();const ready=servers().catch(error=>{status('#page-status',error.message,true);throw error;});ready.catch(()=>{});
  window.Admin={$,$$,el,status,api,run,lock,state,ready,requireAdmin,options,empty,date,refreshServers:servers};
})();
