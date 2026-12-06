(function(){
  const A=Admin,{$,el}=A;let editing;
  function edit(server){
    editing=server?server.id:null;$('#server-edit-target').value=server?String(server.id):'new';
    $('#server-form-title').textContent=server?'编辑服务器 #'+server.id:'新增服务器';
    $('#server-name').value=server?.name||'';$('#server-short-name').value=server?.shortName||'';
    $('#server-native-status').value=String(server?.nativeStatus??2);
    $('#save-server').textContent=server?'保存简称与状态':'新增服务器';$('#cancel-server').hidden=false;
  }
  function renderServers(){
    $('#server-rows').replaceChildren();
    for(const server of A.state.servers){const row=el('tr');for(const [label,value]of [['编号',server.id],['名称',server.name],['简称',server.shortName],['状态',server.statusText]])row.append(el('td',{'data-label':label},value));const td=el('td',{'data-label':'操作'}),button=el('button',{class:'small secondary',type:'button'},'编辑简称 / 状态');button.onclick=()=>{edit(server);$('#server-name').focus();};td.append(button);row.append(td);$('#server-rows').append(row);}
    A.options($('#server-edit-target'),[...A.state.servers.map(server=>({id:server.id,name:server.name+' · '+server.shortName})),{id:'new',name:'＋ 新增服务器'}]);
    A.options($('#server-native-status'),A.state.serverStatusOptions.map(row=>({id:row.value,name:row.name})));
    if(editing===undefined)editing=A.state.server;edit(A.state.servers.find(server=>server.id===editing));
  }
  function reset(){edit(A.state.servers.find(server=>server.id===A.state.server));}
  async function load(){
    const [accounts,roles]=await Promise.all([A.api('/api/accounts'),A.api('/api/roles')]);
    $('#stats').replaceChildren();
    for(const [label,value,detail]of [['服务器',A.state.servers.length,'当前管理：'+(A.state.servers.find(s=>s.id===A.state.server)?.name||A.state.server)],['游戏账号',accounts.length,'账号全服共用'],['当前服角色',roles.length,'各服角色独立保存']]){const card=el('div',{class:'card stat'});card.append(el('span',{},label),el('strong',{},value),el('span',{},detail));$('#stats').append(card);}
    $('#module-links').replaceChildren();
    for(const [path,title,detail,scope]of [['modules','模块管理','外部模块、内置规则与武学设置','全服'],['admin','角色与培养','属性、轮次、经脉、武学和装备','当前服'],['accounts','账号与存档','批量账号、角色复制与数据备份','全局账号 / 当前服角色'],['items','物品与飞鸽','发放资源、装备与设置备用人机','当前服'],['notices','全服公告','公告发布、记录及独立密码','全服'],['tournament','武林大会','参赛名单、淘汰赛排期与结果','全服']]){const link=el('a',{class:'module-link',href:'/'+path+'?server='+A.state.server});link.append(el('span',{class:'eyebrow'},scope),el('strong',{},title),el('p',{},detail));$('#module-links').append(link);}
    renderServers();
  }
  $('#cancel-server').onclick=reset;
  $('#server-edit-target').onchange=event=>edit(A.state.servers.find(server=>String(server.id)===event.target.value));
  $('#new-server').onclick=()=>{edit(null);$('#server-name').focus();};
  $('#server-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#server-status',async()=>{const name=$('#server-name').value.trim();if(!name)throw Error('请输入服务器名称');await A.api('/api/servers',{data:{...(editing===null?{}:{id:editing}),name,shortName:$('#server-short-name').value.trim()||((editing||Math.max(...A.state.servers.map(s=>s.id))+1)+'服'),nativeStatus:Number($('#server-native-status').value)}});await A.refreshServers();await load();reset();A.status('#server-status','服务器简称与状态已保存。');});};
  A.requireAdmin(load);
})();
