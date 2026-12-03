(function(){
  const A=Admin,M=AdminModel,{$,el}=A;let state={},players=[],ids=[];
  const labels={3:'32 进 16',4:'16 进 8',5:'8 进 4',6:'半决赛',7:'决赛'},statuses={pending:'等待开赛',playing:'进行中',done:'已结束',void:'无胜者'};
  const name=id=>!id?'轮空':players.find(p=>String(p.roleID)===String(id))?.name||'#'+id;
  function button(text,fn,disabled){const node=el('button',{type:'button',class:'small secondary'},text);node.disabled=!!disabled;node.onclick=fn;return node;}
  function render(preserve=true){
    const previous=preserve?Object.fromEntries(A.$$('[data-round]').map(row=>[row.dataset.round,{start:row.querySelector('.start').value,end:row.querySelector('.end').value}])):{};
    $('#seeds').replaceChildren();ids.forEach((id,index)=>{const row=el('li'),controls=el('div',{class:'row'});row.append(el('span',{class:'seed-name'},(index+1)+'. '+name(id)+' · #'+id));controls.append(button('上移',()=>{[ids[index-1],ids[index]]=[ids[index],ids[index-1]];render();},index===0),button('下移',()=>{[ids[index+1],ids[index]]=[ids[index],ids[index+1]];render();},index===ids.length-1),button('移除',()=>{ids.splice(index,1);render();}));row.append(controls);$('#seeds').append(row);});
    $('#seed-count').textContent='已选 '+ids.length+' / 32 人';if(!ids.length)A.empty($('#seeds'),'从角色列表中添加参赛者');
    $('#rounds').replaceChildren();if(ids.length<2){A.empty($('#rounds'),'至少添加 2 名参赛者后设置比赛时间');return;}
    for(let round=8-Math.ceil(Math.log2(ids.length));round<=7;round++){const row=el('div',{class:'round-row','data-round':round}),grid=el('div',{class:'field-grid two'});row.append(el('h3',{},labels[round]));for(const key of ['start','end']){const label=el('label',{class:'field'},key==='start'?'开赛时间':'结束时间'),input=el('input',{type:'datetime-local',class:key,required:true});input.value=previous[round]?.[key]??M.toInput(state.rounds.find(r=>r.round===round)?.[key]);label.append(input);grid.append(label);}row.append(grid);$('#rounds').append(row);}
  }
  async function load(){
    state=await A.api('/api/tournament');players=state.players||[];ids=[...(state.roleIDs||[])];$('#enabled').checked=!!state.enabled;$('#signup-start').value=M.toInput(state.signupStart);$('#signup-end').value=M.toInput(state.signupEnd);A.options($('#players'),players.map(p=>({id:p.roleID,name:p.name+' · #'+p.roleID+(p.serverID?' · '+p.serverID+'服':'')})));render(false);
    $('#tournament-summary').textContent='第 '+(state.season||0)+' 届 · '+(state.enabled?'开放':'未开放')+' · '+(state.matches||[]).length+' 场比赛';$('#matches').replaceChildren();
    for(const match of state.matches||[]){const card=el('article',{class:'match-card'}),head=el('div',{class:'row spread'});head.append(el('strong',{},(labels[match.round]||match.id)+' · '+match.id),el('span',{class:'badge neutral'},statuses[match.status]||match.status));card.append(head,el('p',{},(typeof match.a==='number'?name(match.a):match.a+' 场胜者')+'　对　'+(typeof match.b==='number'?name(match.b):match.b+' 场胜者')),el('p',{class:'help'},A.date(match.start)+' — '+A.date(match.end)));if(match.winner)card.append(el('p',{},'胜者：'+name(match.winner)));$('#matches').append(card);}
    if(!(state.matches||[]).length)A.empty($('#matches'),'尚未生成签表');
  }
  $('#add-player').onclick=()=>{const id=Number($('#players').value);if(!id)return;if(ids.includes(id)){A.status('#tournament-status','此角色已在签表中。',true);return;}if(ids.length>=32){A.status('#tournament-status','签表最多 32 人。',true);return;}ids.push(id);render();};
  $('#save-tournament').onclick=()=>A.run($('#save-tournament'),'#tournament-status',async()=>{
    if(ids.length<2)throw Error('请至少添加 2 名参赛者');const signupStart=M.fromInput($('#signup-start').value),signupEnd=M.fromInput($('#signup-end').value);if(signupEnd<=signupStart)throw Error('报名结束须晚于开始');
    const rounds=A.$$('[data-round]').map(row=>({round:Number(row.dataset.round),start:M.fromInput(row.querySelector('.start').value),end:M.fromInput(row.querySelector('.end').value)}));let prior=signupEnd;for(const round of rounds){if(round.start<prior||round.end<=round.start)throw Error('各轮须顺序开始，不能与报名或上一轮重叠');prior=round.end;}
    if(!confirm('生成新一届 '+ids.length+' 人签表？当前报名与比赛结果会被清空。'))return;
    await A.api('/api/tournament',{data:{enabled:$('#enabled').checked,roleIDs:[...ids],signupStart,signupEnd,rounds}});await load();A.status('#tournament-status','新一届签表已保存。');
  });
  $('#refresh-tournament').onclick=()=>A.run($('#refresh-tournament'),'#tournament-status',async()=>{if(confirm('重新读取将放弃未保存的签表和排期，继续？'))await load();});
  A.requireAdmin(load);
})();
