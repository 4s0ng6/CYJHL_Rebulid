(function(){
  const A=Admin,{$,el}=A,selected=new Set();
  let users=[];
  const filtered=()=>users.filter(u=>(u.account+' '+u.name+' '+u.roleID).toLowerCase().includes($('#search').value.trim().toLowerCase()));
  function count(){$('#selected-count').textContent='已选 '+selected.size+' 个';}
  function render(){
    const host=$('#targets');host.replaceChildren();
    for(const user of filtered()){
      const box=el('input',{type:'checkbox'}),label=el('label');
      box.checked=selected.has(user.account);
      box.onchange=()=>{if(box.checked)selected.add(user.account);else selected.delete(user.account);count();};
      label.append(box,el('span',{},user.name+' · '+user.account+' / #'+user.roleID));host.append(label);
    }
    if(!host.children.length)A.empty(host,'没有匹配的本服角色');
    count();
  }
  async function refresh(){
    users=(await A.api('/api/accounts')).filter(u=>u.roleID&&!u.creationPending);
    selected.clear();
    const previous=$('#copy-source').value;
    A.options($('#copy-source'),users.map(u=>({id:u.roleID,name:u.account+' · '+u.name})));
    if(users.some(u=>String(u.roleID)===previous))$('#copy-source').value=previous;
    A.options($('#transfer-account'),users.map(u=>({id:u.account,name:u.account+' · '+u.name})));
    A.options($('#delete-target'),[{id:'',name:users.length?'请选择要删除的本服角色':'本服暂无已创建角色'},
      ...users.map(u=>({id:u.roleID,name:u.name+' · '+u.account+' / #'+u.roleID+(u.online?' · 在线':'')}))]);
    A.options($('#transfer-server'),A.state.servers.filter(s=>s.id!==A.state.server).map(s=>({id:s.id,name:s.name+' · '+s.statusText})));
    render();
  }
  $('#search').oninput=render;
  $('#select-targets').onclick=()=>{for(const u of filtered())selected.add(u.account);render();};
  $('#clear-targets').onclick=()=>{selected.clear();render();};
  $('#copy').onclick=()=>A.run($('#copy'),'#copy-status',async()=>{
    const sourceID=$('#copy-source').value,mode=$('#copy-mode').value,chosen=users.filter(u=>selected.has(u.account));
    if(!sourceID)throw Error('当前服没有可复制的来源角色');
    if(chosen.some(u=>!u.roleID))throw Error('选择中包含尚未在当前服创建角色的账号，请先取消选择。');
    const targets=chosen.filter(u=>String(u.roleID)!==sourceID);if(!targets.length)throw Error('请选择来源之外的目标角色');
    if(!confirm('将'+(mode==='backpack'?'来源背包':'来源角色存档')+'覆盖到当前服 '+targets.length+' 个角色？'+(mode==='backpack'?'保留目标穿戴装备和角色属性。':'保留目标账号、密码和名字。')))return;
    const data=await A.api('/api/accounts/copy',{data:{sourceID,mode,targetIDs:targets.map(u=>u.roleID)}});
    A.status('#copy-status',data.results.map(row=>(users.find(u=>String(u.roleID)===String(row.roleID))?.account||row.roleID)+'：'+(row.ok?'复制成功，请重新读档':row.error)).join('\n'),data.results.some(row=>!row.ok));await refresh();
  });
  $('#transfer-role').onclick=()=>A.run($('#transfer-role'),'#transfer-status',async()=>{
    const account=$('#transfer-account').value,targetServerID=Number($('#transfer-server').value);
    if(!account||!targetServerID)throw Error('请选择当前服角色与目标服务器');
    const target=A.state.servers.find(s=>Number(s.id)===targetServerID);
    if(!confirm('将 '+account+' 的当前服角色转移到 '+target.name+'（'+target.shortName+'）？转移后原服不再保留该角色，该角色需重新登录；目标服已有角色时将拒绝操作。'))return;
    await A.api('/api/accounts/transfer',{data:{account,targetServerID}});await refresh();A.status('#transfer-status','转服成功，角色 ID 与进度已保留，请重新登录并选择目标服。');
  });
  $('#refresh-roles').onclick=()=>A.run($('#refresh-roles'),'#delete-status',async()=>{
    await refresh();A.status('#delete-status','已更新本服列表，请重新选择角色。');
  });
  $('#delete-role').onclick=()=>A.run($('#delete-role'),'#delete-status',async()=>{
    const target=users.find(u=>String(u.roleID)===$('#delete-target').value);
    if(!target)throw Error('请先选择一个已创建的本服角色');
    const {account,serverID,roleID,revision,name}=target;
    const realm=A.state.servers.find(s=>s.id===serverID);
    if(!realm||serverID!==A.state.server)throw Error('区服已变化，请刷新后重试');
    if(!confirm('永久删除「'+realm.name+'」的 '+name+'（账号 '+account+'，角色 #'+roleID+'）？\n该角色会下线，存档无法撤销。账号与其他区服角色保留。'))return;
    const unlock=A.lock($('#page-content'));
    try{
      await A.api('/api/role',{role:roleID,method:'DELETE',data:{account,serverID,roleID,revision}});
      $('#delete-target').value='';
      await refresh();
      A.status('#delete-status','已删除 '+name+' #'+roleID+'。账号 '+account+' 可重新进入本服建角。');
    }finally{unlock();}
  });
  A.requireAdmin(refresh);
})();
