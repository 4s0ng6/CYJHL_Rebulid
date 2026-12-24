(function(){
  const A=Admin,M=AdminModel,{$,el}=A;let users=[],catalog=[],selected=new Set(),cart=new Map(),limit=60;
  const targetRows=()=>{const q=$('#target-search').value.trim().toLowerCase();return users.filter(u=>(u.account+' '+u.name+' '+u.roleID).toLowerCase().includes(q));};
  function renderTargets(){const host=$('#targets');host.replaceChildren();for(const user of targetRows()){const label=el('label'),input=el('input',{type:'checkbox','aria-label':'选择 '+user.account});input.checked=selected.has(user.roleID);input.onchange=()=>{input.checked?selected.add(user.roleID):selected.delete(user.roleID);$('#target-count').textContent='已选 '+selected.size;};const name=el('span',{},user.name);name.append(el('small',{},' · '+user.account+' / #'+user.roleID));label.append(input,name);host.append(label);}if(!host.children.length)A.empty(host,'没有匹配的当前服角色');$('#target-count').textContent='已选 '+selected.size;}
  function renderItems(){const q=$('#item-search').value.trim().toLowerCase(),type=$('#item-type').value,rows=catalog.filter(i=>(!type||i.type===type)&&(i.name+' '+i.key+' '+i.type).toLowerCase().includes(q)),host=$('#items');host.replaceChildren();for(const item of rows.slice(0,limit)){const row=el('div',{class:'item-row'}),name=el('p',{},item.name),button=el('button',{type:'button',class:'small secondary'},cart.has(item.key)?'已添加':'添加');name.append(el('small',{},item.type+' · '+(item.id||item.key)));button.onclick=()=>{if(!cart.has(item.key))cart.set(item.key,{...item,quantity:1});renderCart();renderItems();};row.append(name,button);host.append(row);}if(!rows.length)A.empty(host,'没有匹配的物品或资源');$('#item-count').textContent='找到 '+rows.length+' 项，显示 '+Math.min(limit,rows.length)+' 项';$('#more-items').hidden=limit>=rows.length;}
  function renderCart(){const host=$('#cart');host.replaceChildren();for(const item of cart.values()){const row=el('div',{class:'cart-row'}),name=el('p',{},item.name),label=el('label',{class:'field'},'数量'),input=el('input',{type:'number',min:1,max:1e9,step:1,'aria-label':item.name+'数量'}),remove=el('button',{class:'small danger',type:'button'},'移除');input.value=item.quantity;input.oninput=()=>{item.quantity=input.value;};label.append(input);remove.onclick=()=>{cart.delete(item.key);renderCart();renderItems();};row.append(name,label,remove);host.append(row);}if(!cart.size)A.empty(host,'从上方物品列表添加要发送的奖励');$('#cart-count').textContent=cart.size+' 项';}
  const rewardRows=()=>[...cart.values()].map(item=>({key:item.key,quantity:M.integer(item.quantity,item.name+'数量',1,1e9)}));
  async function load(){
    const orders=A.state.ordersPage;
    const values=await Promise.all([A.api('/api/items'),orders?[]:A.api('/api/accounts')]);
    catalog=values[0];users=values[1].filter(u=>u.roleID&&!u.creationPending);
    const types=[...new Set(catalog.map(i=>i.type))];
    $('#item-type').replaceChildren(new Option('全部类型',''),...types.map(type=>new Option(type,type)));
    $('#secret-orders').hidden=!orders;
    $('#send').parentElement.hidden=orders;
    $('#targets').closest('section').hidden=orders;
    $('#page-content .grid').classList.toggle('two-col',!orders);
    $('h1').textContent=orders?'全服暗号':'物品与飞鸽';
    $('h1 + p').textContent=orders?'从清单选择奖励并创建暗号，所有区服即时生效。':'向当前服角色发送物品和资源。';
    $('#items').closest('section').querySelector('h2').textContent=orders?'1. 添加物品与资源':'2. 添加物品与资源';
    const summary=$('#cart').closest('section');
    summary.querySelector('h2').textContent=orders?'2. 确认奖励清单':'3. 确认发送清单';
    summary.querySelector('p').textContent=orders?'保存暗号后，玩家可以在游戏设置中领取。':'玩家通过原飞鸽传书领取附件。';
    renderTargets();renderItems();renderCart();
    if(orders)await refreshOrders();
  }
  $('#target-search').oninput=renderTargets;$('#select-targets').onclick=()=>{for(const user of targetRows())selected.add(user.roleID);renderTargets();};$('#clear-targets').onclick=()=>{selected.clear();renderTargets();};
  $('#item-search').oninput=()=>{limit=60;renderItems();};$('#item-type').onchange=()=>{limit=60;renderItems();};$('#more-items').onclick=()=>{limit+=60;renderItems();};
  $('#send').onclick=()=>A.run($('#send'),'#mail-status',async()=>{if(!selected.size||!cart.size)throw Error('请选择接收角色并添加物品');const rows=rewardRows();const title=$('#mail-title').value.trim(),content=$('#mail-content').value.trim();if(!title)throw Error('请填写邮件标题');if(!confirm('向当前服 '+selected.size+' 个角色发送 '+rows.length+' 项奖励？'))return;const unlock=A.lock($('#page-content'));try{const result=await A.api('/api/mail',{data:{targetIDs:[...selected],rows,title,content}});cart.clear();renderCart();renderItems();A.status('#mail-status','已发送给 '+result.targets+' 个账号。邮件编号：'+result.id);}finally{unlock();}});
  const panel=$('#loadout-panel'),stat=$('#loadout-stat'),suit=$('#loadout-suit');
  const priority=$('#loadout-priority'),attack=$('#loadout-attack');
  const skillMode=$('#loadout-skill-mode'),weaponSkill=$('#loadout-weapon-skill'),sharedSkill=$('#loadout-shared-skill');
  const slots=['武器','衣服','头饰','护腕','鞋子','项链','戒指'],refineFields=[];
  const preferences=()=>({
    priority:priority.value,attack:attack.value==='yes',skillMode:skillMode.value,
    refinements:refineFields.map(field=>Number(field.value)),
    ...(skillMode.value==='1+6'?{weaponSkill:Number(weaponSkill.value)}:{}),
    ...(skillMode.value!=='off'?{sharedSkill:Number(sharedSkill.value)}:{}),
  });
  let presets, pendingLoadout;
  const currentSuit=()=>presets.suits.find(s=>s.id===Number(suit.value));
  function weaponOptions(){
    const previous=weaponSkill.value,skills=currentSuit().weaponSkills;
    weaponSkill.replaceChildren(new Option('请选择外功',''),...skills.map(s=>new Option(s.name,s.id)));
    if(skills.some(s=>String(s.id)===previous))weaponSkill.value=previous;
  }
  function preview(){
    const selectedSuit=currentSuit();
    const primary=stat.selectedOptions[0].text;
    const prefs=preferences();
    const changes=prefs.refinements.filter((id,i)=>id!==presets.refinements[i].defaultID).length;
    $('#refine-state').textContent=changes?'已调整 '+changes+' 件':'默认配置';
    const enabled=prefs.skillMode!=='off',split=prefs.skillMode==='1+6';
    weaponSkill.closest('label').hidden=!split;
    sharedSkill.closest('label').hidden=!enabled;
    $('#loadout-shared-label').textContent=split?'其余六件 · 内功或轻功':'全部七件 · 内功或轻功';
    $('#loadout-skill-note').hidden=!enabled;
    $('#loadout-skill-note').textContent='每件用一条洗炼增加 '+presets.skillLevel+' 级所选武学。所有接收角色使用相同选择。';
    $('#send-loadout').disabled=enabled&&(!prefs.sharedSkill||(split&&!prefs.weaponSkill));
    $('#loadout-fallback').hidden=prefs.attack||enabled;
    $('#loadout-preview').replaceChildren(...selectedSuit.pieces.map((piece,i)=>{
      const choice=piece.choices.find(c=>c.priority===prefs.priority&&c.attack===prefs.attack);
      const attrs=[primary,...(enabled?choice.skillAttrs:choice.attrs)];
      if(enabled){
        const field=split&&i===0?weaponSkill:sharedSkill;
        attrs.push(field.value?field.selectedOptions[0].text+' +'+presets.skillLevel+' 级':'待选武学');
      }
      const row=el('div');
      row.append(el('strong',{},piece.name),el('small',{},' · '+piece.gem+' · '+choice.gemAttr+' · '+refineFields[i].selectedOptions[0].text),
        el('p',{class:'help'},attrs.join('、')));
      return row;
    }));
  }
  stat.onchange=priority.onchange=attack.onchange=weaponSkill.onchange=sharedSkill.onchange=preview;
  suit.onchange=()=>{weaponOptions();preview();};
  skillMode.onchange=()=>{
    if(skillMode.value!=='1+6')weaponSkill.value='';
    if(skillMode.value==='off')sharedSkill.value='';
    preview();
  };
  $('#quick-loadout').onclick=()=>A.run($('#quick-loadout'),'#loadout-status',async()=>{
    if(!presets){
      presets=await A.api('/api/mail');
      A.options(stat,presets.stats);
      A.options(suit,presets.suits);
      A.options(priority,presets.priorities);
      presets.refinements.forEach(({choices,defaultID},i)=>{
        const label=el('label',{class:'field'},slots[i]+' · '+currentSuit().pieces[i].gem);
        const field=el('select');
        A.options(field,choices);
        field.value=defaultID;
        field.onchange=preview;
        refineFields.push(field);
        label.append(field);
        $('#refine-fields').append(label);
      });
      $('#reset-refine').onclick=()=>{
        refineFields.forEach((field,i)=>{field.value=presets.refinements[i].defaultID;});
        preview();
      };
      weaponOptions();
      sharedSkill.replaceChildren(new Option('请选择内功或轻功',''));
      for(const [type,label] of [[3,'内功'],[2,'轻功']]){
        const group=el('optgroup',{label});
        for(const skill of presets.sharedSkills)if(skill.type===type)group.append(new Option(skill.name,skill.id));
        sharedSkill.append(group);
      }
      stat.value='3';
      preview();
    }
    panel.hidden=!panel.hidden;
    $('#quick-loadout').setAttribute('aria-expanded',String(!panel.hidden));
  });
  $('#send-loadout').onclick=()=>A.run($('#send-loadout'),'#loadout-status',async()=>{
    if(!selected.size)throw Error('请先选择接收角色');
    const targetIDs=[...selected].sort((a,b)=>a-b),loadout={stat:Number(stat.value),suit:Number(suit.value),...preferences()};
    const realm=A.state.servers.find(s=>s.id===A.state.server);
    const names=users.filter(u=>selected.has(u.roleID)).slice(0,5).map(u=>u.name+' (#'+u.roleID+')');
    const labels=[stat,suit,priority,attack].map(select=>select.selectedOptions[0].text);
    if(loadout.skillMode==='off')labels.push('不生成武学等级');
    else labels.push(loadout.skillMode==='1+6'
      ?'1+6 '+weaponSkill.selectedOptions[0].text+' ×1、'+sharedSkill.selectedOptions[0].text+' ×6'
      :'0+7 '+sharedSkill.selectedOptions[0].text+' ×7');
    const label=labels.join(' · ');
    const details=refineFields.map((field,i)=>slots[i]+' · '+field.selectedOptions[0].text).join('\n');
    if(!confirm('向'+realm.name+'的 '+names.join('、')+(selected.size>5?' 等':'')+' 共 '+selected.size+' 个角色发送「'+label+'」七件套？\n\n魂晶精炼\n'+details))return;
    const key=JSON.stringify([realm.id,targetIDs,loadout]);
    // Keep the same ticket if the server committed but the reply was lost.
    if(pendingLoadout?.key!==key){
      const requestID=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
      pendingLoadout={key,requestID};
    }
    const unlock=A.lock($('#page-content')),unlockServer=A.lock($('#topbar'));
    try{
      const result=await A.api('/api/mail',{data:{targetIDs,loadout,requestID:pendingLoadout.requestID}});
      pendingLoadout=null;
      A.status('#loadout-status','已向 '+result.targets+' 个角色发送「'+label+'」七件套。邮件编号：'+result.id);
    }finally{unlockServer();unlock();}
  });
  const endpoint='/api/admin/secret-orders';
  let settings;
  function renderOrders(data) {
    settings=data;
    const host=$('#order-list'), byKey=new Map(catalog.map(row=>[row.key,row]));
    host.replaceChildren();
    if(!data.orders.length)A.empty(host,'暂无全服暗号');
    for(const order of data.orders){
      const row=el('div',{class:'stack'}),bar=el('div',{class:'row'});
      const rewards=order.rows.map(r=>({...byKey.get(r.key),...r}));
      const edit=el('button',{type:'button',class:'small secondary'},'载入清单');
      const toggle=el('button',{type:'button',class:'small secondary'},order.enabled?'停用':'启用');
      const remove=el('button',{type:'button',class:'small danger'},'删除');
      edit.onclick=()=>{
        if(cart.size&&!confirm('用这个暗号的奖励替换当前清单？'))return;
        cart=new Map(rewards.map(r=>[r.key,{...r}]));
        $('#order-key').value=order.key;
        renderCart();renderItems();$('#cart').scrollIntoView({block:'center'});
      };
      toggle.onclick=()=>changeOrder(toggle,{action:'enable',key:order.key,enabled:!order.enabled});
      remove.onclick=()=>{
        if(confirm('删除全服暗号“'+order.key+'”？已领取的奖励和记录将保留。'))
          changeOrder(remove,{action:'remove',key:order.key});
      };
      bar.append(el('strong',{},order.key),el('span',{class:'badge neutral'},order.enabled?'已启用':'已停用'),edit,toggle,remove);
      row.append(bar,el('p',{class:'help'},rewards.map(r=>(r.name||r.key)+' × '+r.quantity).join('、')));
      host.append(row);
    }
  }
  function refreshOrders(){
    return A.run($('#refresh-orders'),'#order-status',async()=>{
      renderOrders(await A.api(endpoint));
      A.status('#order-status','');
    });
  }
  function changeOrder(button,change) {
    return A.run(button,'#order-status',async()=>{
      if(!settings)throw Error('请先刷新暗号列表');
      if(change.action==='save'){
        change.key=$('#order-key').value.trim().normalize('NFC');
        if(!change.key||!cart.size)throw Error('请填写暗号并添加奖励');
        change.rows=rewardRows();
        const existing=settings.orders.some(order=>order.key===change.key);
        if(!confirm((existing?'更新':'新增并启用')+'全服暗号“'+change.key+'”，共 '+change.rows.length+' 项奖励？'))return;
      }
      const unlock=A.lock($('#page-content'));
      try{
        renderOrders(await A.api(endpoint,{data:{...change,revision:settings.revision}}));
        if(change.action==='save'){
          $('#order-key').value='';cart.clear();renderCart();renderItems();
        }
        A.status('#order-status','全服暗号设置已保存');
      }finally{unlock();}
    });
  }
  $('#refresh-orders').onclick=refreshOrders;
  $('#save-order').onclick=()=>changeOrder($('#save-order'),{action:'save'});
  A.requireAdmin(load);
})();
