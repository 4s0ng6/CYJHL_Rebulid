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

  const mode=$('#theft-mode'),enabled=$('#theft-enabled'),inputs=A.$$('#theft-fields input');
  const labels={tiers:['2,000 两','3,000 两','4,000 两'],rolls:['基础 2,000 两','追加 1,000 两','再加 1,000 两']};
  let theft;
  function previewTheft(){
    const rates=inputs.map(input=>input.valueAsNumber);
    const tiers=mode.value==='tiers';
    const total=rates.reduce((sum,n)=>sum+Math.round(n*100),0)/100;
    const invalid=inputs.some(input=>!input.validity.valid);
    const error=invalid?'每项请填 0 至 100，最多两位小数。':
      tiers && total!==100?'当前合计 '+total+'%，三档合计须为 100%。':'';
    const amounts=tiers?[2000,3000,4000]:[2000,1000,1000];
    const expected=rates.reduce((sum,n,i)=>sum+n*amounts[i]/100,0);
    A.status('#theft-preview',error || (tiers?'合计 100%，每场只抽一档。':'三次独立判定，所得可叠加，概率合计不限。')+
      '按当前输入，每次平均可偷得 '+Number(expected.toFixed(2))+' 两。',!!error);
    return error?null:rates;
  }
  function fillTheft(rates){
    inputs.forEach((input,i)=>{input.value=rates[i];});
    previewTheft();
  }
  function showTheftMode(){
    A.$$('#theft-fields span').forEach((node,i)=>{node.textContent=labels[mode.value][i]+'（%）';});
    $('#theft-presets').hidden=mode.value!=='tiers';
    fillTheft(theft.mode===mode.value?theft.rates:theft.defaults[mode.value]);
  }
  function renderTheft(data){
    theft=data;
    const badge=$('#theft-badge');
    enabled.checked=data.enabled;
    badge.textContent=data.enabled?'全服测试中':'已关闭';
    badge.className=data.enabled?'badge warn':'badge neutral';
    mode.value=data.mode;
    const rates=data.enabled?data.rates:data.defaults.tiers;
    $('#theft-current').textContent=(data.enabled?'当前生效 · ':'原版概率 · ')+
      labels[data.enabled?data.mode:'tiers'].map((label,i)=>label+' '+rates[i]+'%').join(' / ');
    $('#theft-editor').hidden=$('#save-theft').hidden=$('#reset-theft').hidden=false;
    showTheftMode();
  }
  async function updateTheft(action){
    const options={};
    if(action!=='read'){
      const rates=action==='save'?previewTheft():null;
      if(action==='save' && !rates)throw Error('请先修正上方概率。');
      options.method='PATCH';
      options.data={revision:theft.revision,enabled:action==='save' && enabled.checked,
        mode:rates?mode.value:'tiers',rates:rates || theft.defaults.tiers};
    }
    const unlock=A.lock($('#theft-panel'));
    try{
      renderTheft(await A.api(endpoint+'/theft',options));
      A.status('#theft-status',{read:'',save:theft.enabled?'已保存并启用，全服下一场战斗生效。':'已保存概率，测试已关闭，沿用原版判定。',
        reset:'已关闭测试并恢复默认值。'}[action]);
    }finally{unlock();}
  }
  $('#theft-editor').oninput=()=>A.status('#theft-status','有未保存的修改。');
  mode.onchange=showTheftMode;
  $('#theft-fields').oninput=previewTheft;
  A.$$('#theft-presets button').forEach((button,i)=>{
    button.onclick=()=>{
      fillTheft(inputs.map((_,j)=>i===j?100:0));
      A.status('#theft-status',enabled.checked?'已填入，请保存测试设置。':'已填入。勾选「启用探云手测试」并保存后生效。');
    };
  });
  for(const [id,action] of [['save','save'],['reset','reset'],['refresh','read']]){
    const button=$('#'+id+'-theft');
    button.onclick=()=>A.run(button,'#theft-status',()=>updateTheft(action));
  }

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
    await Promise.all([A.run($('#bot-server'),'#bot-status',loadPool),A.run($('#refresh-theft'),'#theft-status',()=>updateTheft('read'))]);
    if(location.hash==='#theft-panel')requestAnimationFrame(()=>$('#theft-panel').scrollIntoView({block:'center'}));
  });
})();
