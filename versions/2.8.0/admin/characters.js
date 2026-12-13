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
    users=(await A.api('/api/accounts')).filter(u=>u.roleID);
    selected.clear();
    const previous=$('#copy-source').value;
    A.options($('#copy-source'),users.map(u=>({id:u.roleID,name:u.account+' · '+u.name})));
    if(users.some(u=>String(u.roleID)===previous))$('#copy-source').value=previous;
    A.options($('#transfer-account'),users.map(u=>({id:u.account,name:u.account+' · '+u.name})));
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
  A.requireAdmin(refresh);
})();
