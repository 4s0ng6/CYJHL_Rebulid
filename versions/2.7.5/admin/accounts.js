(function(){
  const A=Admin,M=AdminModel,{$,el}=A;let users=[],selected=new Set();
  const filtered=()=>{const q=$('#account-search').value.trim().toLowerCase();return users.filter(u=>(u.account+' '+u.name+' '+(u.roleID||'')).toLowerCase().includes(q));};
  function render(){
    const rows=filtered();$('#account-rows').replaceChildren();
    for(const user of rows){const row=el('tr'),cell=el('td',{'data-label':'选择账号',class:'select-cell'}),box=el('input',{type:'checkbox','aria-label':'选择 '+user.account});box.checked=selected.has(user.account);box.onchange=()=>{box.checked?selected.add(user.account):selected.delete(user.account);render();};cell.append(box);row.append(cell);
      for(const [label,value]of [['账号',user.account],['当前服角色',user.name||'尚未创建角色'],['角色 ID',user.roleID||'—'],['账号状态',user.enabled?(user.online?'在线':'启用'):'停用'],['创建时间',A.date(user.createdAt)]]){const td=el('td',{'data-label':label});if(label==='当前服角色'&&user.roleID)td.append(el('a',{href:'/admin?server='+A.state.server+'&role='+user.roleID},value));else td.textContent=value;row.append(td);}$('#account-rows').append(row);}
    if(!rows.length){const row=el('tr'),cell=el('td',{colspan:6},'没有匹配的账号');row.append(cell);$('#account-rows').append(row);}
    $('#account-count').textContent='共 '+users.length+' 个 · 显示 '+rows.length+' 个';$('#selected-count').textContent='已选 '+selected.size+' 个';
    $('#select-all').checked=!!rows.length&&rows.every(u=>selected.has(u.account));$('#select-all').indeterminate=rows.some(u=>selected.has(u.account))&&!$('#select-all').checked;
  }
  async function refresh(){users=await A.api('/api/accounts');selected=new Set([...selected].filter(account=>users.some(u=>u.account===account)));const previous=$('#copy-source').value;A.options($('#copy-source'),users.filter(u=>u.roleID).map(u=>({id:u.roleID,name:u.account+' · '+u.name})));if(users.some(u=>String(u.roleID)===previous))$('#copy-source').value=previous;
    A.options($('#transfer-account'),users.filter(u=>u.roleID).map(u=>({id:u.account,name:u.account+' · '+u.name})));
    A.options($('#transfer-server'),A.state.servers.filter(s=>String(s.id)!==String(A.state.server)).map(s=>({id:s.id,name:s.name+' · '+s.shortName+' · '+s.statusText})));render();}
  function results(rows){return rows.map(row=>row.account+'：'+(row.ok?'成功':row.error)).join('\n');}
  async function batch(action,rows,target){const data=await A.api('/api/accounts',{data:{action,rows}});await refresh();A.status(target,results(data.results),data.results.some(r=>!r.ok));return data;}
  $('#account-search').oninput=render;$('#refresh').onclick=()=>A.run($('#refresh'),'#account-status',refresh);$('#clear-selection').onclick=()=>{selected.clear();render();};
  $('#select-all').onchange=event=>{for(const user of filtered())event.target.checked?selected.add(user.account):selected.delete(user.account);render();};
  for(const button of A.$$('[data-action]'))button.onclick=()=>A.run(button,'#account-status',async()=>{
    if(!selected.size)throw Error('请先选择账号');const action=button.dataset.action,password=$('#batch-password').value;
    if(action==='reset_password'&&password.length<10)throw Error('新密码至少 10 位');
    if(['remove','disable','reset_password'].includes(action)&&!confirm((action==='remove'?'移除':action==='disable'?'停用':'重置密码：')+' '+selected.size+' 个账号？此操作影响所有服务器并撤销登录。'+(action==='remove'?'角色存档将保留。':'')))return;
    await batch(action,[...selected].map(account=>({account,password})),'#account-status');$('#batch-password').value='';
  });
  $('#create').onclick=()=>A.run($('#create'),'#create-status',async()=>{const rows=M.accountRows($('#create-rows').value),data=await batch('create',rows,'#create-status');if(data.results.every(row=>row.ok))$('#create-rows').value='';});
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
  window.addEventListener('local-backup-saved',event=>A.status('#backup-status',event.detail.ok?'备份已保存':event.detail.canceled?'已取消保存':'保存失败：'+event.detail.error,!event.detail.ok&&!event.detail.canceled));
  $('#export-data').onclick=()=>A.run($('#export-data'),'#backup-status',async()=>{const content=JSON.stringify(await A.api('/api/data/export'),null,2);if(window.LocalFiles?.saveBackup){window.LocalFiles.saveBackup(content);A.status('#backup-status','请选择备份保存位置');}else{const url=URL.createObjectURL(new Blob([content],{type:'application/json'})),link=el('a',{href:url,download:'MapleBZ-backup-'+new Date().toISOString().slice(0,10)+'.json'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);A.status('#backup-status','备份文件已生成，请检查浏览器下载记录。');}});
  $('#import-data').onclick=()=>$('#backup-file').click();
  $('#backup-file').onchange=event=>{const file=event.target.files[0];event.target.value='';if(!file)return;A.run($('#import-data'),'#backup-status',async()=>{if(file.size>64*1024*1024)throw Error('备份不能超过 64 MB');let backup;try{backup=JSON.parse(await file.text());}catch{throw Error('备份不是有效的 JSON 文件');}
    const legacy=!backup.format&&backup.roles&&typeof backup.roles==='object'&&!Array.isArray(backup.roles);
    if(!legacy&&(backup.format!=='maple-bz-offline'||![0,1,2].includes(backup.version)))throw Error('请选择账号与角色备份或早期 roles.json 存档');
    if(!confirm('恢复备份会替换账号、角色存档及备份中的区服登记，并退出所有账号。确认恢复 '+file.name+'？'))return;
    const result=await A.api('/api/data/import',{data:backup});alert('已恢复 '+result.accounts+' 个账号，请使用备份中的管理员密码重新登录。');location.href='/accounts?server=1';
  });};
  $('#password-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#password-status',async()=>{await A.api('/api/admin/password',{data:{oldPassword:$('#old-password').value,password:$('#new-password').value}});$('#password-form').reset();alert('管理员密码已更新，请重新登录。');location.href='/accounts?server='+A.state.server;});};
  A.requireAdmin(refresh);
})();
