(function(){
  'use strict';
  const A=Admin,M=AdminModel,{$,el}=A;
  const labels={3:'32 进 16',4:'16 进 8',5:'8 进 4',6:'半决赛',7:'决赛'};
  const statuses={pending:'等待开赛',playing:'进行中',done:'已结束',void:'无胜者'};
  let state,players,ids,dirty=false,manual=new Map();
  function name(id){
    if(!id)return '轮空';
    const p=players.get(id);
    return p?p.serverName+' · '+p.name+' #'+id:'已不在候选名单 #'+id;
  }
  function button(text,fn,disabled){
    const node=el('button',{type:'button',class:'small secondary'},text);
    node.disabled=disabled;node.onclick=fn;return node;
  }
  function candidates(){
    const query=$('#player-search').value.trim().toLowerCase();
    return [...players.values()].filter(p=>!ids.includes(p.roleID)&&
      [p.serverName,p.serverShortName,p.account,p.name,p.roleID].join(' ').toLowerCase().includes(query));
  }
  function options(){
    const rows=candidates();
    A.options($('#players'),rows.length?rows.map(p=>({id:p.roleID,name:name(p.roleID)})):[{id:'',name:'没有可添加的角色'}]);
    $('#add-all').textContent='加入全部候选（'+rows.length+'）';
    A.status('#seed-status','');
  }
  function update(idsNext){
    ids=idsNext;dirty=true;renderSeeds();renderRounds();
    A.status('#tournament-status','');
  }
  function renderSeeds(){
    options();
    $('#seed-count').textContent=ids.length+' / 32 人';
    const host=$('#seeds');host.replaceChildren();
    if(!ids.length){A.empty(host,'请添加 2 至 32 名角色');return;}
    function move(i,j){
      const order=ids.slice();[order[i],order[j]]=[order[j],order[i]];update(order);
    }
    ids.forEach((id,i)=>{
      const row=el('li'),controls=el('div',{class:'row'});
      controls.append(button('上移',()=>move(i,i-1),i===0),button('下移',()=>move(i,i+1),i===ids.length-1),
        button('移除',()=>update(ids.filter(n=>n!==id)),false));
      row.append(el('span',{class:'seed-name'},(i+1)+'. '+name(id)),controls);host.append(row);
    });
  }
  function add(more){
    if(!more.length)return A.status('#seed-status','没有可添加的角色。',true);
    if(ids.length+more.length>32)return A.status('#seed-status','签表最多 32 人，请先筛选候选角色。',true);
    update(ids.concat(more));
  }
  function defaults(){
    const now=Math.floor(Date.now()/60000)*60000;
    $('#signup-start').value=M.toInput(now);
    $('#signup-end').value=M.toInput(now+30*60000);
  }
  function schedule(){
    return {durationMinutes:Number($('#duration').value),breakMinutes:Number($('#break').value)};
  }
  function preview(){return tournamentPlan(ids.length,M.fromInput($('#signup-end').value),schedule());}
  function manualRows(rows){
    return new Map(rows.map(r=>[r.round,{start:M.toInput(r.start),end:M.toInput(r.end)}]));
  }
  function renderRounds(){
    const host=$('#rounds'),auto=$('#automatic').checked;
    host.replaceChildren();host.classList.remove('error');$('#timing').hidden=!auto;
    if(ids.length<2)return A.empty(host,'选好参赛者后，这里会显示各轮赛程');
    if(auto){
      try{
        for(const round of preview()){
          const row=el('div',{class:'row spread round-preview'});
          row.append(el('strong',{},labels[round.round]),el('span',{},A.date(round.start)+' — '+A.date(round.end)));
          host.append(row);
        }
      }catch(error){A.status(host,error.message,true);}
      return;
    }
    for(let round=8-Math.ceil(Math.log2(ids.length));round<=7;round++){
      const row=el('div',{class:'round-row','data-round':round}),grid=el('div',{class:'field-grid two'});
      if(!manual.has(round))manual.set(round,{start:'',end:''});
      const values=manual.get(round);
      for(const key of ['start','end']){
        const label=el('label',{class:'field'},key==='start'?'开赛时间':'结束时间');
        const input=el('input',{type:'datetime-local',class:key,required:true});
        input.value=values[key];input.oninput=()=>{values[key]=input.value;};
        label.append(input);grid.append(label);
      }
      row.append(el('h3',{},labels[round]),grid);host.append(row);
    }
  }
  function renderEvent(){
    const matches=state.matches,registered=new Set(state.applied);
    $('#tournament-summary').textContent=matches.length
      ?'第 '+state.season+' 届 · '+(state.enabled?'开放':'暂停')+' · 已报名 '+registered.size+' / '+state.roleIDs.length+' 人 · 共 '+matches.length+' 场'
      :'尚未生成签表';
    $('#toggle-tournament').hidden=!matches.length;
    $('#toggle-tournament').textContent=state.enabled?'暂停本届':'开放本届';
    const host=$('#matches');host.replaceChildren();
    if(!matches.length)return A.empty(host,'生成签表后可在这里查看报名及比赛结果');
    function slot(value){
      if(typeof value==='number')return name(value)+(value&&registered.has(value)?'（已报名）':'');
      const prior=matches.find(m=>m.id===value);
      return prior?.winner?name(prior.winner):prior?.status==='void'?'轮空':value+' 场胜者';
    }
    for(const match of matches){
      const card=el('article',{class:'match-card'}),head=el('div',{class:'row spread'});
      head.append(el('strong',{},labels[match.round]+' · '+match.id),el('span',{class:'badge neutral'},statuses[match.status]||match.status));
      card.append(head,el('p',{},slot(match.a)+'　对　'+slot(match.b)),el('p',{class:'help'},A.date(match.start)+' — '+A.date(match.end)));
      if(match.winner)card.append(el('p',{},'胜者为 '+name(match.winner)));
      host.append(card);
    }
  }
  async function load(){
    const result=await A.api('/api/tournament');
    players=new Map(result.players.map(p=>[p.roleID,p]));
    state=result;ids=state.roleIDs.slice();dirty=false;
    $('#player-search').value='';
    $('#enabled').checked=state.matches.length?state.enabled:true;
    $('#automatic').checked=!state.rounds.length||!!state.schedule;
    $('#duration').value=state.schedule?.durationMinutes??15;
    $('#break').value=state.schedule?.breakMinutes??5;
    manual=manualRows(state.rounds);
    if(state.rounds.length){
      $('#signup-start').value=M.toInput(state.signupStart);$('#signup-end').value=M.toInput(state.signupEnd);
    }else defaults();
    renderSeeds();renderRounds();renderEvent();A.status('#tournament-status','');A.status('#event-status','');
  }
  function run(button,target,action){
    return A.run(button,target,async()=>{
      const unlock=A.lock($('#page-content'));
      try{await action();}finally{unlock();}
    });
  }
  $('#player-search').oninput=options;
  $('#add-player').onclick=()=>add($('#players').value?[Number($('#players').value)]:[]);
  $('#add-all').onclick=()=>add(candidates().map(p=>p.roleID));
  $('#clear-seeds').onclick=()=>{if(ids.length&&confirm('清空待保存名单？本届签表不会改变。'))update([]);};
  $('#draw').addEventListener('input',event=>{if(!['player-search','players'].includes(event.target.id))dirty=true;});
  for(const id of ['signup-end','duration','break'])$('#'+id).oninput=renderRounds;
  $('#start-now').onclick=()=>{defaults();dirty=true;renderRounds();};
  $('#automatic').onchange=()=>{
    if(!$('#automatic').checked&&ids.length>=2){
      try{manual=manualRows(preview());}catch{ /* Manual fields remain editable. */ }
    }
    renderRounds();
  };
  $('#save-tournament').onclick=()=>run($('#save-tournament'),'#tournament-status',async()=>{
    if(ids.length<2||ids.some(id=>!players.has(id)))throw Error('请移除不可用的参赛者，保留至少两名可参赛角色');
    const signupStart=M.fromInput($('#signup-start').value),signupEnd=M.fromInput($('#signup-end').value);
    if(signupEnd<=signupStart)throw Error('报名结束须晚于开始');
    const data={revision:state.revision,enabled:$('#enabled').checked,roleIDs:ids,signupStart,signupEnd};
    if($('#automatic').checked){
      preview();data.schedule=schedule();
    }else{
      data.rounds=[];let prior=signupEnd;
      for(let round=8-Math.ceil(Math.log2(ids.length));round<=7;round++){
        const values=manual.get(round),start=M.fromInput(values.start),end=M.fromInput(values.end);
        if(start<prior||end<=start)throw Error('各轮比赛时间不能与报名或上一轮重叠');
        data.rounds.push({round,start,end});prior=end;
      }
    }
    if(!confirm('生成新一届 '+ids.length+' 人签表？'+(state.matches.length?'将清空当前报名和比赛结果。':'')))return;
    await A.api('/api/tournament',{data});await load();
    A.status('#tournament-status','第 '+state.season+' 届签表已保存。');
  });
  $('#toggle-tournament').onclick=()=>run($('#toggle-tournament'),'#event-status',async()=>{
    const enabled=!state.enabled;
    if(!confirm((enabled?'开放':'暂停')+'第 '+state.season+' 届赛事？报名与结果将保留，比赛时间不会顺延。'))return;
    state=await A.api('/api/tournament',{method:'PATCH',data:{enabled,revision:state.revision}});
    renderEvent();A.status('#event-status',enabled?'本届赛事已开放。':'本届赛事已暂停。');
  });
  $('#refresh-tournament').onclick=()=>run($('#refresh-tournament'),'#event-status',async()=>{
    if(!dirty||confirm('重新读取会放弃未保存的排期和名单，继续？'))await load();
  });
  A.requireAdmin(load);
})();
