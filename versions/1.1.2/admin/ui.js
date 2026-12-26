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
    const body=options.data===undefined?options.body:JSON.stringify(options.data);
    let response;try{response=await fetch(path,{method,headers,credentials:'same-origin',cache:'no-store',body});}catch{throw Error('连接失败，请检查网络后刷新；提交结果未确认时请先核对数据。');}
    let data;try{data=await response.json();}catch{throw Error('服务未返回有效数据（HTTP '+response.status+'），请检查访问地址。');}
    if(!response.ok){const error=Error(data.error||'请求失败（HTTP '+response.status+'）');error.status=response.status;throw error;}
    return data;
    }finally{if(writing)state.pendingWrites--;}
  }
  function canLeave(){
    if(state.pendingWrites||state.saving){
      status('#page-status','正在保存，请稍后再返回。',true);
      $('#page-status')?.scrollIntoView({block:'nearest'});
      return false;
    }
    return !state.isDirty?.() || confirm('有尚未保存的更改，确认放弃并离开？');
  }
  window.addEventListener('beforeunload',event=>{
    if(state.pendingWrites||state.saving||state.isDirty?.()){event.preventDefault();event.returnValue='';}
  });
  function link(path,server=state.server,role=state.role){
    if(!local(path))return '/'+path;
    const url=new URL('/'+path,location.origin);
    url.searchParams.set('server',server);
    if(role)url.searchParams.set('role',role);
    return url.pathname+url.search;
  }
  function selectRole(server,role){
    state.server=server;state.role=role;
    sessionStorage.setItem('bz-admin-server',String(server));
    if(role)sessionStorage.setItem('bz-admin-role',server+'/'+role);
    else sessionStorage.removeItem('bz-admin-role');
    for(const a of $$('[data-nav]'))a.href=link(a.dataset.nav);
    $('.brand').href=link('manage');
  }
  function lock(host){const controls=[...host.querySelectorAll('input,select,textarea,button')].map(node=>[node,node.disabled]);for(const [node]of controls)node.disabled=true;return()=>{for(const [node,disabled]of controls)node.disabled=disabled;};}
  async function run(button,target,action){if(button?.disabled)return;if(button){button.disabled=true;button.setAttribute('aria-busy','true');}try{return await action();}catch(error){status(target,error.message,true);return null;}finally{if(button){button.disabled=false;button.removeAttribute('aria-busy');}}}
  const globalPages=[
    ['manage','服务器管理'],['accounts','账号与存档','创建账号、管理登录权限和备份全服存档'],
    ['rogue','无量天机','设置每周天象、探云手测试概率和各服备用对手'],['tournament','武林大会','报名名单、淘汰赛排期和结果'],
    ['notices','全服公告','发布公告、查看记录和修改公告密码'],['modules','模块管理','活动排期、外部模块和武学规则'],
    ['items?orders=1','全服暗号','配置游戏内暗号和对应奖励，每个账号跨服限领一次'],
  ];
  const localPages=[['admin','角色与培养'],['characters','角色存档、转服与删除'],['items','物品与飞鸽']];
  const local=path=>localPages.some(([key])=>key===path);
  const page=document.body.dataset.page==='items'&&new URLSearchParams(location.search).get('orders')==='1'
    ? 'items?orders=1' : document.body.dataset.page;
  state.ordersPage=page==='items?orders=1';
  function mount(){
    const compact={manage:'区服',accounts:'账号',rogue:'无量',tournament:'大会',notices:'公告',modules:'模块','items?orders=1':'暗号',admin:'角色培养',characters:'角色存档',items:'物品飞鸽'};
    const sidebar=el('aside',{class:'sidebar'}),brand=el('a',{class:'brand',href:'/manage'},'暴走英雄坛');brand.append(el('span',{},'江湖管理工作台'));sidebar.append(brand);
    const nav=el('nav',{class:'side-nav','aria-label':'管理模块'});
    for(const [scope,pages]of [['全服设置',globalPages],['本服设置',localPages]]){
      const group=el('div',{class:'nav-group','aria-label':scope,role:'group'});
      group.append(el('strong',{class:'scope-title'},scope));
      for(const [path,title]of pages){
        const a=el('a',{href:'/'+path,'data-nav':path,'aria-label':title});
        a.append(el('span',{class:'nav-full'},title),el('span',{class:'nav-short'},compact[path]));
        if(page===path)a.setAttribute('aria-current','page');
        group.append(a);
      }
      nav.append(group);
    }
    sidebar.append(nav);const foot=el('div',{class:'sidebar-footer'});foot.append(el('span',{},'服务端管理 · 单机存档'));
    if(window!==window.top||window.LocalFiles)foot.append(el('span',{},'点击悬浮球返回游戏'));
    else foot.append(el('a',{href:'/',target:'_blank',rel:'noopener'},'打开游戏入口 ↗'));
    sidebar.append(foot);$('#navigation').replaceWith(sidebar);
    const top=$('#topbar');top.className='topbar';const hint=el('div',{class:'topbar-status'});hint.append(el('span',{class:'status-dot'}),el('span',{},local(page)?'本服设置':'全服设置'));
    const actions=el('div',{class:'top-actions'});
    if(local(page)){
      const label=el('label',{class:'server-picker'},'服务器');
      label.append(el('select',{id:'server-select','aria-label':'选择管理服务器'}));
      actions.append(label);
    }
    const logout=el('button',{id:'global-logout',class:'text-button',type:'button',hidden:true},'退出登录');actions.append(logout);top.append(hint,actions);
    logout.onclick=()=>run(logout,'#page-status',async()=>{await api('/api/admin/logout',{method:'POST'});location.href='/account?server='+state.server;});
  }
  async function servers(data){
    data??=await api('/api/servers');state.serverRevision=data.revision;state.servers=data.servers||[];state.serverStatusOptions=data.statusOptions||[];
    const requested=Number(new URLSearchParams(location.search).get('server')||sessionStorage.getItem('bz-admin-server')||data.defaultServerId||1);
    state.server=state.servers.some(row=>row.id===requested)?requested:(data.defaultServerId||1);
    sessionStorage.setItem('bz-admin-server',String(state.server));
    const select=$('#server-select');
    if(select){
      select.replaceChildren(...state.servers.map(row=>new Option(row.name+' · '+row.shortName+' · '+row.statusText,row.id)));
      select.value=state.server;
      select.onchange=()=>{const next=new URL(location.href);next.searchParams.set('server',select.value);next.searchParams.delete('role');location.href=next.pathname+next.search;};
    }
    const params=new URLSearchParams(location.search);
    const [lastServer,lastRole]=(sessionStorage.getItem('bz-admin-role')||'').split('/');
    const role=params.get('role')||(!params.has('server')&&Number(lastServer)===state.server?lastRole:null);
    selectRole(state.server,requested===state.server && /^[1-9][0-9]*$/.test(role) ? Number(role) : null);
    return data;
  }
  function loginPanel(){
    let box=$('#admin-login');if(box)return box;
    box=el('section',{id:'admin-login',class:'card login-card',hidden:true});box.innerHTML='<div class="login-mark" aria-hidden="true">管</div><h2>登录管理工作台</h2><p class="help">使用管理账号访问角色、账号及服务器设置。</p><form id="admin-login-form"><label class="field">管理账号<input id="admin-account" name="username" autocomplete="username" value="admin" required></label><label class="field">管理密码<input id="admin-password" name="password" type="password" autocomplete="current-password" required></label><button type="submit">登录工作台</button><p id="login-status" class="status" role="alert"></p></form>';
    $('main').insertBefore(box,$('#page-content'));return box;
  }
  async function requireAdmin(load){
    const box=loginPanel();const show=()=>{box.hidden=false;$('#page-content').hidden=true;$('#global-logout').hidden=true;$('#admin-password').value='';};
    const enter=async()=>{await load();state.authorized=true;box.hidden=true;$('#page-content').hidden=false;$('#global-logout').hidden=false;};
    $('#admin-login-form').onsubmit=event=>{event.preventDefault();run(event.submitter,'#login-status',async()=>{await api('/api/admin/login',{data:{account:$('#admin-account').value,password:$('#admin-password').value}});$('#admin-password').value='';await enter();const next=AdminModel.safeNext(new URLSearchParams(location.search).get('next'));if(next)location.href=next;});};
    try{const [,auth]=await Promise.all([ready,api('/api/admin/auth')]);if(auth.admin)await enter();else show();}catch(error){show();status('#login-status',error.message,true);}
  }
  function options(select,rows,label='name',value='id'){select.replaceChildren(...rows.map(row=>new Option(row[label],row[value])));}
  function empty(host,text){host.replaceChildren(el('p',{class:'empty'},text));}
  const date=value=>value?new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';
  mount();const ready=servers().catch(error=>{status('#page-status',error.message,true);throw error;});ready.catch(()=>{});
  window.Admin={$,$$,el,status,api,run,lock,state,ready,requireAdmin,options,empty,date,globalPages,refreshServers:servers,selectRole,link,canLeave};
})();
