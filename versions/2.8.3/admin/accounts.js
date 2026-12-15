(function(){
  const A=Admin,M=AdminModel,{$,el}=A;let users=[],selected=new Set();
  const realmName=id=>A.state.servers.find(s=>s.id===id)?.name||'#'+id;
  const filtered=()=>{
    const query=$('#account-search').value.trim().toLowerCase();
    return users.filter(u=>[u.account,...u.roles.flatMap(r=>[realmName(r.serverID),r.name,r.roleID])].join(' ').toLowerCase().includes(query));
  };
  function render(){
    const rows=filtered();$('#account-rows').replaceChildren();
    for(const user of rows){const row=el('tr'),cell=el('td',{'data-label':'选择账号',class:'select-cell'}),box=el('input',{type:'checkbox','aria-label':'选择 '+user.account});box.checked=selected.has(user.account);box.onchange=()=>{box.checked?selected.add(user.account):selected.delete(user.account);render();};cell.append(box);row.append(cell);
      const roles=el('td',{'data-label':'各服角色与 ID',class:'role-links'});
      for(const r of user.roles)roles.append(el('a',{href:'/admin?server='+r.serverID+'&role='+r.roleID},realmName(r.serverID)+' · '+r.name+' #'+r.roleID));
      if(!user.roles.length)roles.textContent='尚未创建角色';
      row.append(el('td',{'data-label':'账号'},user.account),roles,
        el('td',{'data-label':'账号状态'},user.enabled?(user.roles.some(r=>r.online)?'在线':'启用'):'停用'),
        el('td',{'data-label':'创建时间'},A.date(user.createdAt)));
      $('#account-rows').append(row);
    }
    if(!rows.length){const row=el('tr'),cell=el('td',{colspan:5},'没有匹配的账号');row.append(cell);$('#account-rows').append(row);}
    $('#account-count').textContent='共 '+users.length+' 个 · 显示 '+rows.length+' 个';$('#selected-count').textContent='已选 '+selected.size+' 个';
    $('#select-all').checked=!!rows.length&&rows.every(u=>selected.has(u.account));$('#select-all').indeterminate=rows.some(u=>selected.has(u.account))&&!$('#select-all').checked;
  }
  async function refresh(){
    users=await A.api('/api/admin/accounts');
    selected=new Set([...selected].filter(account=>users.some(u=>u.account===account)));
    render();
  }
  function results(rows){return rows.map(row=>row.account+'：'+(row.ok?'成功':row.error)).join('\n');}
  async function batch(action,rows,target){const data=await A.api('/api/admin/accounts',{data:{action,rows,...(action==='create'?{initialServerID:Number($('#initial-server').value)}:{})}});await refresh();A.status(target,results(data.results),data.results.some(r=>!r.ok));return data;}
  $('#account-search').oninput=render;$('#refresh').onclick=()=>A.run($('#refresh'),'#account-status',refresh);$('#clear-selection').onclick=()=>{selected.clear();render();};
  $('#select-all').onchange=event=>{for(const user of filtered())event.target.checked?selected.add(user.account):selected.delete(user.account);render();};
  for(const button of A.$$('[data-action]'))button.onclick=()=>A.run(button,'#account-status',async()=>{
    if(!selected.size)throw Error('请先选择账号');const action=button.dataset.action,password=$('#batch-password').value;
    if(action==='reset_password'&&password.length<10)throw Error('新密码至少 10 位');
    if(['remove','disable','reset_password'].includes(action)&&!confirm((action==='remove'?'移除':action==='disable'?'停用':'重置密码：')+' '+selected.size+' 个账号？此操作影响所有服务器并撤销登录。'+(action==='remove'?'角色存档将保留。':'')))return;
    await batch(action,[...selected].map(account=>({account,password})),'#account-status');$('#batch-password').value='';
  });
  $('#create').onclick=()=>A.run($('#create'),'#create-status',async()=>{const rows=M.accountRows($('#create-rows').value),data=await batch('create',rows,'#create-status');if(data.results.every(row=>row.ok))$('#create-rows').value='';});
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
  A.requireAdmin(async()=>{
    A.options($('#initial-server'),A.state.servers);
    await refresh();
  });
})();
