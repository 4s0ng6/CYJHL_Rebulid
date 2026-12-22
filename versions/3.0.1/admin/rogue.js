(function(){
  const A=Admin,{$,el}=A;
  const endpoint='/api/admin/rogue';
  let sky, users=[], selected=new Set(), pool;
  const skyName=id=>sky.options.find(row=>row.id===id)?.name || '关闭天象';
  function preview(){
    const value=$('#sky-id').value;
    $('#sky-preview').textContent=value==='auto'
      ? '每周一北京时间 00:01 按当前赛季配置顺序轮换。'
      : '固定设置将持续到下次修改。'+skyName(Number(value));
  }
  function renderSky(data){
    sky=data;
    $('#sky-current').textContent='当前生效 · '+skyName(data.active)+(data.id===null?'（自动轮换）':'');
    const select=$('#sky-id');
    A.options(select,[{id:'auto',name:'按周自动轮换'},{id:0,name:'关闭天象'},
      ...data.options.map(row=>({id:row.id,name:'#'+row.id+' · '+row.name}))]);
    select.value=data.id===null?'auto':String(data.id);
    preview();
  }
  async function updateSky(save){
    const unlock=A.lock($('#sky-panel'));
    try {
      const value=$('#sky-id').value;
      const options=save?{method:'PATCH',data:{revision:sky.revision,id:value==='auto'?null:Number(value)}}:{};
      renderSky(await A.api(endpoint,options));
      A.status('#sky-status',save?'已保存，全服新局生效。':'已读取最新设置。');
    }finally{unlock();}
  }
  $('#sky-id').onchange=preview;
  $('#save-sky').onclick=()=>A.run($('#save-sky'),'#sky-status',()=>updateSky(true));
  $('#refresh-sky').onclick=()=>A.run($('#refresh-sky'),'#sky-status',()=>updateSky(false));

  function renderBots(){
    const host=$('#bot-roles'),query=$('#bot-search').value.trim().toLowerCase();
    host.replaceChildren();
    for(const user of users){
      const name=user.name+' · '+user.account+' / #'+user.roleID;
      if(!name.toLowerCase().includes(query))continue;
      const label=el('label'),check=el('input',{type:'checkbox'}),id=Number(user.roleID);
      check.checked=selected.has(id);
      check.onchange=()=>{if(check.checked)selected.add(id);else selected.delete(id);};
      label.append(check,el('span',{},name));host.append(label);
    }
    if(!host.children.length)A.empty(host,'没有匹配的角色');
  }
  function showPool(ids){
    selected=new Set(ids);
    const names=ids.map(id=>users.find(u=>Number(u.roleID)===id)?.name || '#'+id);
    $('#bot-list').textContent='已保存 · '+(names.join('、')||'系统试炼者');
    renderBots();
  }
  async function loadPool(){
    const server=Number($('#bot-server').value);
    pool=null;users=[];selected.clear();$('#bot-list').textContent='';$('#bot-search').value='';
    A.status('#bot-status','正在读取名单…');renderBots();
    const [accounts,bots]=await Promise.all([A.api('/api/accounts',{server}),A.api('/api/rogue-bots',{server})]);
    if(server!==Number($('#bot-server').value))return;
    pool=server;users=accounts.filter(u=>u.roleID&&!u.creationPending);showPool(bots.targetIDs);A.status('#bot-status','');
  }
  async function saveBots(clear){
    if(!pool || pool!==Number($('#bot-server').value))throw Error('请重新读取名单');
    if(!clear && !selected.size)throw Error('请选择备用角色，或恢复系统试炼者');
    const unlock=A.lock($('#bot-panel'));
    try {
      const data=await A.api('/api/rogue-bots',{server:pool,data:{targetIDs:clear?[]:[...selected]}});
      showPool(data.targetIDs);A.status('#bot-status','该服备用对手已保存。');
    }finally{unlock();}
  }
  $('#bot-search').oninput=renderBots;
  $('#bot-server').onchange=()=>A.run($('#bot-server'),'#bot-status',loadPool);
  $('#save-bots').onclick=()=>A.run($('#save-bots'),'#bot-status',()=>saveBots(false));
  $('#clear-bots').onclick=()=>A.run($('#clear-bots'),'#bot-status',()=>saveBots(true));
  A.requireAdmin(async()=>{
    renderSky(await A.api(endpoint));
    A.options($('#bot-server'),A.state.servers);
    await A.run($('#bot-server'),'#bot-status',loadPool);
  });
})();
