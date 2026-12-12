(function(){
  const A=Admin,{$,el}=A;
  const api=(path='',options={})=>A.api('/api/notices'+path,options);
  async function load(){
    const {authorized}=await api('/auth');$('#notice-login').hidden=authorized;$('#notice-workspace').hidden=!authorized;if(!authorized)return;
    const rows=await api();$('#notice-count').textContent='共 '+rows.length+' 条公告';$('#notice-rows').replaceChildren();
    for(const row of rows){const article=el('article',{class:'notice-card'}),head=el('div',{class:'row spread'}),heading=el('div'),button=el('button',{class:'small danger',type:'button'},'删除');heading.append(el('h3',{},row.title),el('small',{},A.date(row.at)+' · 北京时间'));head.append(heading,button);article.append(head,el('p',{class:'notice-body'},row.content));button.onclick=()=>A.run(button,'#notice-status',async()=>{if(!confirm('删除公告“'+row.title+'”？此操作立即影响所有服务器。'))return;await api('/'+row.id,{method:'DELETE'});await load();A.status('#notice-status','公告已删除。');});$('#notice-rows').append(article);}
    if(!rows.length)A.empty($('#notice-rows'),'尚未发布公告');
  }
  $('#notice-login-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#notice-login-status',async()=>{await api('/login',{data:{password:$('#notice-password').value}});$('#notice-password').value='';await load();});};
  $('#publish-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#publish-status',async()=>{const title=$('#notice-title').value.trim(),content=$('#notice-content').value.trim();if(!title||!content)throw Error('请填写标题与正文');await api('',{data:{title,content}});$('#publish-form').reset();$('#notice-length').textContent='0 / 20000';await load();A.status('#publish-status','公告已发布到全服。');});};
  $('#notice-content').oninput=()=>{$('#notice-length').textContent=$('#notice-content').value.length+' / 20000';};
  $('#notice-password-form').onsubmit=event=>{event.preventDefault();A.run(event.submitter,'#notice-password-status',async()=>{await api('/password',{data:{oldPassword:$('#notice-old').value,password:$('#notice-new').value}});$('#notice-password-form').reset();await load();A.status('#notice-login-status','公告密码已修改，请重新登录。');});};
  $('#notice-logout').onclick=()=>A.run($('#notice-logout'),'#notice-password-status',async()=>{await api('/logout',{method:'POST'});await load();});$('#refresh-notices').onclick=()=>A.run($('#refresh-notices'),'#notice-status',load);
  A.ready.then(load).catch(error=>A.status('#page-status',error.message,true));
})();
