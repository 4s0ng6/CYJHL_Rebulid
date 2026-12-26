(function(){
  const A=Admin,M=AdminModel,{$,el}=A;let users=[],selected=new Set();
  const realmName=id=>A.state.servers.find(s=>s.id===id)?.name||'#'+id;
  const online=user=>user.enabled&&user.roles.some(r=>r.online);
  function filtered(){
    const query=$('#account-search').value.trim().toLowerCase(),mode=$('#account-filter').value;
    return users.filter(u=>{
      if(!!u.removed!==(mode==='removed'))return false;
      if(mode==='online'&&!online(u)||mode==='enabled'&&!u.enabled||mode==='disabled'&&u.enabled)return false;
      if(mode==='empty'&&u.roles.some(r=>!r.creationPending))return false;
      return [u.account,...u.roles.flatMap(r=>[realmName(r.serverID),r.name,r.roleID])].join(' ').toLowerCase().includes(query);
    });
  }
  function updateSelection(rows){
    $('#selected-count').textContent='已选 '+selected.size+' 个';
    $('#select-all').checked=!!rows.length&&selected.size===rows.length;
    $('#select-all').indeterminate=!!selected.size&&!$('#select-all').checked;
  }
  function render(){
    const rows=filtered(),removed=$('#account-filter').value==='removed';
    $('#normal-actions').hidden=removed;
    $('[data-action="reset_password"]').hidden=removed;
    $('[data-action="restore"]').hidden=!removed;
    $('#password-label').textContent=removed?'恢复时设置新密码':'为已选账号重置密码';
    $('#account-rows').replaceChildren();
    for(const user of rows){const row=el('tr'),cell=el('td',{'data-label':'选择账号',class:'select-cell'}),box=el('input',{type:'checkbox','aria-label':'选择 '+user.account});box.checked=selected.has(user.account);box.onchange=()=>{box.checked?selected.add(user.account):selected.delete(user.account);updateSelection(rows);};cell.append(box);row.append(cell);
      const roles=el('td',{'data-label':'各服角色与 ID',class:'role-links'});
      for(const r of user.roles){
        const label=realmName(r.serverID)+' · '+(r.creationPending?'待建角':r.name)+' #'+r.roleID+(r.online?' · 在线':'');
        roles.append(r.creationPending||removed?el('span',{},label):el('a',{href:'/admin?server='+r.serverID+'&role='+r.roleID},label));
      }
      if(!user.roles.length)roles.textContent='尚未创建角色';
      row.append(el('td',{'data-label':'账号'},user.account),roles,
        el('td',{'data-label':'账号状态'},removed?'已移除':online(user)?'在线':user.enabled?'启用':'停用'),
        el('td',{'data-label':'创建时间'},A.date(user.createdAt)));
      $('#account-rows').append(row);
    }
    if(!rows.length){const row=el('tr'),cell=el('td',{colspan:5},'没有匹配的账号');row.append(cell);$('#account-rows').append(row);}
    $('#account-count').textContent='显示 '+rows.length+' 个 · 已移除 '+users.filter(u=>u.removed).length+' 个';
    updateSelection(rows);
  }
  async function refresh(){
    users=await A.api('/api/admin/accounts?includeRemoved=1');
    selected=new Set(filtered().filter(u=>selected.has(u.account)).map(u=>u.account));
    render();
  }
  function results(rows){return rows.map(row=>row.account+'：'+(row.ok?'成功':row.error)).join('\n');}
  async function batch(action,rows,target){
    const unlock=A.lock($('#page-content'));
    try{
      const input={action,rows};
      if(action==='create')input.initialServerID=Number($('#initial-server').value)||null;
      const data=await A.api('/api/admin/accounts',{data:input});
      const failed=data.results.filter(r=>!r.ok);
      if(action==='create'){
        $('#create-rows').value=rows.filter((_,i)=>!data.results[i].ok).map(r=>r.account+','+r.password).join('\n');
      }else{
        selected=new Set(failed.map(r=>r.account));
        $('#batch-password').value='';
      }
      await refresh();
      A.status(target,results(data.results),!!failed.length);
    }finally{unlock();}
  }
  function changeFilter(){selected.clear();$('#batch-password').value='';A.status('#account-status','');render();}
  $('#account-search').oninput=changeFilter;$('#account-filter').onchange=changeFilter;
  $('#refresh').onclick=()=>A.run($('#refresh'),'#account-status',refresh);$('#clear-selection').onclick=()=>{selected.clear();render();};
  $('#select-all').onchange=event=>{for(const user of filtered())event.target.checked?selected.add(user.account):selected.delete(user.account);render();};
  for(const button of A.$$('[data-action]'))button.onclick=()=>A.run(button,'#account-status',async()=>{
    if(!selected.size)throw Error('请先选择账号');const action=button.dataset.action,password=$('#batch-password').value;
    const needsPassword=['reset_password','restore'].includes(action);
    if(needsPassword&&(password.length<10||password.length>128))throw Error('新密码须为 10 至 128 位');
    const names=[...selected],summary=names.slice(0,5).join('、')+(names.length>5?' 等':'');
    if(!confirm('对 '+summary+'（共 '+names.length+' 个账号）执行“'+button.textContent+'”？\n此操作影响所有区服。'+(action==='remove'?'各服角色存档会保留。':'')))return;
    await batch(action,names.map(account=>needsPassword?{account,password}:{account}),'#account-status');
  });
  $('#create').onclick=()=>A.run($('#create'),'#create-status',()=>batch('create',M.accountRows($('#create-rows').value),'#create-status'));
  window.addEventListener('local-backup-saved',event=>A.status('#backup-status',event.detail.ok?'备份已保存':event.detail.canceled?'已取消保存':'保存失败：'+event.detail.error,!event.detail.ok&&!event.detail.canceled));
  $('#export-data').onclick=()=>A.run($('#export-data'),'#backup-status',async()=>{const content=JSON.stringify(await A.api('/api/data/export'),null,2);if(window.LocalFiles?.saveBackup){window.LocalFiles.saveBackup(content);A.status('#backup-status','请选择备份保存位置');}else{const url=URL.createObjectURL(new Blob([content],{type:'application/json'})),link=el('a',{href:url,download:'MapleBZ-backup-'+new Date().toISOString().slice(0,10)+'.json'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);A.status('#backup-status','备份文件已生成，请检查浏览器下载记录。');}});
  $('#import-data').onclick=()=>$('#backup-file').click();
  $('#backup-file').onchange=event=>{const file=event.target.files[0];event.target.value='';if(!file)return;A.run($('#import-data'),'#backup-status',async()=>{if(file.size>64*1024*1024)throw Error('备份不能超过 64 MB');let backup;try{backup=JSON.parse(await file.text());}catch{throw Error('备份不是有效的 JSON 文件');}
    const legacy=!backup.format&&backup.roles&&typeof backup.roles==='object'&&!Array.isArray(backup.roles);
    if(!legacy&&(backup.format!=='maple-bz-offline'||![0,1,2].includes(backup.version)))throw Error('请选择账号与角色备份或早期 roles.json 存档');
    A.status('#backup-status','正在核对备份和角色格式…');
    const info=await A.api('/api/data/preview',{data:backup});
    const {from,to,marked,steps}=info.schema;
    const schema='存档格式 '+from+(marked?'':'（未标记）')+(from===to?'':' → '+to+'，'+steps.join('、'));
    const summary=info.accounts+' 个账号，'+info.roles+' 个角色，'+info.realms+' 个区服';
    const effects=info.capped+' 个角色的超限余额将下调，'+info.overflow+' 个角色的超额装备会保留。';
    if(!confirm([file.name,schema,summary,effects,'恢复备份会替换账号、角色存档及区服登记，并退出所有账号。确认恢复？'].join('\n'))){
      A.status('#backup-status','已取消恢复，当前数据未改动');return;
    }
    const result=await A.api('/api/data/import',{data:backup});alert('已恢复 '+result.accounts+' 个账号，请使用备份中的管理员密码重新登录。');location.href='/accounts?server=1';
  });};
  $('#password-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#password-status',async()=>{await A.api('/api/admin/password',{data:{oldPassword:$('#old-password').value,password:$('#new-password').value}});$('#password-form').reset();alert('管理员密码已更新，请重新登录。');location.href='/accounts?server='+A.state.server;});};
  A.requireAdmin(async()=>{
    A.options($('#initial-server'),[{id:'',name:'首次选服时再建角'},...A.state.servers]);
    await refresh();
  });
})();
