(function(){
  'use strict';
  const A=Admin,{$,el,state}=A,form=$('#server-form');
  let overview,editing,original;
  const fields=()=>({
    name:$('#server-name').value.trim(),shortName:$('#server-short-name').value.trim(),
    nativeStatus:Number($('#server-native-status').value),
  });
  state.isDirty=()=>!form.hidden && original!==JSON.stringify(fields());
  const discard=()=>!state.isDirty()||confirm('放弃还未保存的区服修改？');
  const showHint=()=>$('#maintenance').hidden=$('#server-native-status').value!=='5';
  function edit(server){
    if(!discard()||state.pendingWrites)return;
    editing=server;
    $('#server-form-title').textContent=server?'编辑区服 #'+server.id:'新增服务器';
    $('#server-name').value=server?.name||'';
    $('#server-short-name').value=server?.shortName||'';
    $('#server-native-status').value=String(server?.nativeStatus??2);
    original=JSON.stringify(fields());form.hidden=false;showHint();
    A.status('#server-status','');$('#server-name').focus();
  }
  function select(server,role){
    A.selectRole(server,role?.roleID);
    const tag=$('#role-state');
    tag.textContent=role?(role.online?'在线':'离线'):'尚未建角';
    tag.className=role?.online?'badge':'badge neutral';
    const actions=$('#role-actions');
    actions.replaceChildren();
    for(const [path,label] of role?[['admin','角色培养'],['items','物品飞鸽'],['characters','存档管理']]:[['accounts','管理账号']])
      actions.append(el('a',{href:A.link(path)},label));
    const links=$('#module-links');links.replaceChildren();
    for(const [path,title,detail] of A.globalPages.slice(1)){
      const link=el('a',{class:'module-link',href:A.link(path)});
      link.append(el('strong',{},title),el('p',{},detail));links.append(link);
    }
  }
  function choose(server,requested){
    const roles=overview.roles.filter(r=>r.serverID===server);
    const current=roles.find(r=>r.roleID===requested) || (!requested&&roles[0]);
    const input=$('#character');
    input.replaceChildren(...roles.map(r=>new Option(r.name+'  #'+r.roleID,r.roleID)));
    if(!current)input.add(new Option(roles.length?'请重新选择角色':'暂无角色',''),0);
    input.value=current?.roleID??'';input.disabled=!roles.length;
    input.onchange=()=>select(server,roles.find(r=>String(r.roleID)===input.value));
    select(server,current);
  }
  function render(){
    const stats=$('#stats');stats.replaceChildren();
    for(const [title,n] of [['开放区服',state.servers.filter(s=>s.enabled).length],['账号',overview.accounts],
      ['角色',overview.roles.length],['在线',overview.roles.filter(r=>r.online).length]]){
      const metric=el('div');metric.append(el('strong',{},n),el('span',{},title));stats.append(metric);
    }
    A.options($('#realm'),state.servers);
    $('#realm').value=state.server;
    $('#realm').onchange=event=>choose(Number(event.target.value));
    choose(state.server,state.role);
    A.options($('#server-native-status'),state.serverStatusOptions.map(s=>({id:s.value,name:s.name})));
    const rows=$('#server-rows');rows.replaceChildren();
    const counts=new Map();
    for(const r of overview.roles)counts.set(r.serverID,(counts.get(r.serverID)||0)+1);
    for(const s of state.servers){
      const row=el('div',{class:'realm-row'}),name=el('div'),button=el('button',{class:'secondary small',type:'button','aria-label':'编辑 '+s.name},'编辑');
      name.append(el('strong',{},s.name),el('small',{},'#'+s.id+' · '+s.shortName+' · '+(counts.get(s.id)||0)+' 个角色'));
      button.onclick=()=>edit(s);
      row.append(name,el('span',{class:s.enabled?'badge':'badge warn'},s.statusText),button);
      rows.append(row);
    }
    $('#refresh-overview').hidden=false;
  }
  async function load(refresh=false){
    const [next,servers]=await Promise.all([A.api('/api/admin/overview'),refresh?A.api('/api/servers'):null]);
    if(servers)await A.refreshServers(servers);
    overview=next;form.hidden=true;render();
  }
  $('#refresh-overview').onclick=event=>{
    if(!discard()||state.pendingWrites)return;
    A.run(event.currentTarget,'#page-status',async()=>{
      const unlock=A.lock($('#server-panel'));
      try{await load(true);A.status('#page-status','');A.status('#server-status','');}
      finally{unlock();}
    });
  };
  $('#server-native-status').onchange=showHint;
  $('#cancel-server').onclick=()=>{form.hidden=true;A.status('#server-status','');};
  $('#new-server').onclick=()=>edit(null);
  form.onsubmit=event=>{
    event.preventDefault();
    A.run($('#save-server'),'#server-status',async()=>{
      const data=fields();
      if(!data.name)throw Error('请输入服务器名称');
      if(editing&&!state.isDirty())return A.status('#server-status','未修改区服设置。');
      if(data.nativeStatus===5&&editing?.nativeStatus!==5&&!confirm('将「'+data.name+'」设为维护并暂停玩家登录？'))return;
      if(editing)data.id=editing.id;
      if(!data.shortName)data.shortName=(data.id??Math.max(...state.servers.map(s=>s.id))+1)+'服';
      const unlock=A.lock($('#server-panel'));
      try{
        data.expectedRevision=state.serverRevision;
        const next=await A.api('/api/servers',{data});
        await A.refreshServers(next);
        form.hidden=true;render();
        A.status('#server-status','已保存「'+data.name+'」。');
      }catch(error){
        if(error.status===409)throw Error('区服设置已被修改。本次未保存，请点顶部“刷新数据”后重试。');
        throw error;
      }finally{unlock();}
    });
  };
  A.requireAdmin(load);
})();
