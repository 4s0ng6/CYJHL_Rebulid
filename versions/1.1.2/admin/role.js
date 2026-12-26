(function(){
  const A=Admin,M=AdminModel,{$,$$,el}=A;let role=null,catalog=null,equipment=[],equipmentRevision=0,roleID=null,generation=0,dirty=false;
  let gearDirty=false,gearID='';
  function changed(event){
    if(event.target.closest('#equipment-attrs'))gearDirty=true;
    else if(!['skill-search','skill-filter','batch-level','equipment'].includes(event.target.id))dirty=true;
  }
  $('#editor').addEventListener('input',changed);$('#editor').addEventListener('change',changed);
  A.state.isDirty=()=>dirty||gearDirty;
  function field(label,input){const node=el('label',{class:'field'},label);node.append(input);return node;}
  function inputNumber(value,min=0,max=1e9){const input=el('input',{type:'number',min,max,step:1});input.value=value;return input;}
  function base(){
    $('#base-fields').replaceChildren();
    for(const [key,[label,index]]of Object.entries(M.fields)){let input;if(key==='gender'){input=el('select');input.add(new Option('男',0));input.add(new Option('女',1));}else input=key==='name'?el('input',{maxlength:16}):inputNumber(0,key==='evilness'?-1e9:0,M.attributeMaximum(key));input.name=key;input.value=key==='gold'?role.curGold:role.baseValueAy[index];$('#base-fields').append(field(label,input));}
    for(const [id,rows,value]of [['realm',catalog.realms,role.innerDegree?.fixed??role.realm??role.baseValueAy[49]??0],['appearance',catalog.appearances,role.appearanceGrade],['spouse',catalog.spouses,role.marryObj?.marryNpc||0],['school',catalog.schools,role.baseValueAy[23]],['senior-school',catalog.seniorSchools,role.seniorSchool||0]]){A.options($('#'+id),rows);if(id==='spouse'&&!rows.some(row=>row.id===value))$('#'+id).add(new Option(value?'当前伴侣 #'+value:'未设置',value));$('#'+id).value=value;}
    const degree=role.innerDegree;
    if(degree){
      const name=id=>id?catalog.realms.find(row=>row.id===id)?.name:'未入境';
      const progress=degree.next===null?'已达最高境界':'晋级需超过 '+degree.next.toLocaleString('zh-CN');
      $('#degree-progress').textContent=(degree.fixed?'固定为'+name(degree.fixed)+'。':'')+
        '原版进度为'+name(degree.earned)+'，累计潜能 '+degree.potential.toLocaleString('zh-CN')+'，'+progress+'。';
    }
    $('#psych').value=role.veinObj?.[0]||0;$('#reset-meridians').checked=false;
  }
  function progression(){
    const data=role.progression||{};$('#rounds').value=data.rounds||0;$('#first-life-name').value=data.firstLifeName||role.baseValueAy[1];$('#progression-fields').replaceChildren();
    for(const [key,title]of [['blood','血脉培养属性点'],['cultivation','专属培养属性点'],['random','培养随机属性点']]){const section=el('div',{class:'section-gap'}),grid=el('div',{class:'field-grid four section-gap'});section.append(el('h3',{},title));for(let i=0;i<4;i++){const input=inputNumber(data[key]?.[i]||0);input.dataset.progression=key;input.dataset.index=i;grid.append(field(['臂力','身法','根骨','悟性'][i],input));}section.append(grid);$('#progression-fields').append(section);}
  }
  function skills(){
    $('#skills').replaceChildren();
    for(const skill of catalog.skills){const row=el('label',{class:'skill-row',title:skill.description||''});row.dataset.name=skill.name;row.dataset.id=skill.id;row.dataset.normal=String(!skill.adminOnly);const span=el('span',{},skill.name);span.append(el('small',{},'#'+skill.id+(skill.adminOnly?(skill.npc?' · NPC':' · 隐藏／暂未开放'):'')));const input=inputNumber(role.skillMap[skill.id]?.[0]||0,0,999);input.dataset.skill=skill.id;input.setAttribute('aria-label',skill.name+'等级');row.append(span,input);$('#skills').append(row);}filterSkills();
  }
  function filterSkills(){const q=$('#skill-search').value.trim().toLowerCase(),mode=$('#skill-filter').value;let count=0;for(const row of $$('.skill-row')){row.hidden=!(row.dataset.name+' '+row.dataset.id).toLowerCase().includes(q)||(mode==='learned'&&!(role.skillMap[row.dataset.id]?.[0]>0))||(mode==='normal'&&row.dataset.normal!=='true');if(!row.hidden)count++;}$('#skill-count').textContent=count+' 门';}
  function equipmentFields(){
    gearDirty=false;gearID=$('#equipment').value;
    const selected=equipment.find(row=>String(row.id)===$('#equipment').value);$('#equipment-attrs').replaceChildren();$('#equipment-empty').hidden=!!selected;$('#save-equipment').disabled=!selected;
    $('#equipment-name').textContent=selected?selected.name+' · '+(selected.equipped?'已穿戴':'背包')+' · #'+selected.id:'';
    if(!selected)return;
    for(const [key,value]of Object.entries(selected.attrs)){const row=el('div',{class:'equipment-row'}),type=el('select',{class:'attr-type'}),strength=inputNumber(Array.isArray(value)?value[1]:value,1),skill=el('select',{class:'attr-skill'});strength.className='attr-strength';for(const option of selected.options)type.add(new Option(option.name,option.key));type.value=key;for(const option of selected.skills)skill.add(new Option(option.name,option.id));skill.value=Array.isArray(value)?value[0]:selected.skills[0]?.id;const skillLabel=field('关联武学',skill),valueLabel=field('实际数值',strength),hint=el('small',{class:'help'});valueLabel.append(hint);const update=reset=>{const option=selected.options.find(option=>String(option.key)===type.value);hint.textContent='原随机上限 '+(option?.max??'—');if(reset)strength.value=option?.max??1;skillLabel.hidden=type.value!=='19';};type.onchange=()=>update(true);update(false);row.append(field('属性种类',type),valueLabel,skillLabel);$('#equipment-attrs').append(row);}
  }
  let gearRequest,skillsRequest;
  function showPanel(){
    const tab=$('[data-tab][aria-selected=true]')?.dataset.tab;
    const seq=generation;
    if(tab==='skills'&&!$('#skills').children.length){
      $('#skill-count').textContent='读取中…';
      skillsRequest??=A.api('/api/catalog?view=skills').catch(error=>{skillsRequest=null;throw error;});
      skillsRequest.then(rows=>{
        if(seq!==generation||$('#skills').children.length)return;
        catalog.skills=rows;skills();
      }).catch(error=>{if(seq===generation)A.status('#skill-count',error.message,true);});
    }
    if(tab!=='equipment'||gearRequest)return;
    $('#equipment-name').textContent='正在读取装备…';
    gearRequest=A.api('/api/equipment?view=editor',{role:roleID}).then(gear=>{
      if(seq!==generation)return;
      if(gear.adminRevision!==role.adminRevision)throw Error('管理数据已变更，请重新读取角色。');
      equipment=gear.equipment||[];equipmentRevision=gear.adminRevision;
      A.options($('#equipment'),equipment.map(row=>({id:row.id,name:row.name+(row.equipped?' · 已穿戴':'')+' · #'+row.id})));
      if(equipment.some(row=>String(row.id)===gearID))$('#equipment').value=gearID;
      equipmentFields();
    }).catch(error=>{
      if(seq===generation){gearRequest=null;A.status('#equipment-name',error.message,true);}
    });
  }
  function caption(account,name,id){return account+' · '+name+' #'+id;}
  async function load(saved){
    const id=roleID,seq=++generation;if(!id)return;
    $('#editor').hidden=true;A.status('#role-status','');A.status('#page-status','');$('#role-info').textContent='正在读取角色…';
    try{
      const next=saved??await A.api('/api/role?view=editor',{role:id});
      if(seq!==generation||id!==roleID)return;
      if(next.roleID!==id||next.serverID!==A.state.server)throw Error('区服或角色已改变，请重新选择。');
      if(role?.roleID!==id)gearID='';
      role=next;equipment=[];gearRequest=null;
      const selected=$('#accounts').selectedOptions[0];
      if(selected?.value===String(id))selected.text=caption(role.baseValueAy[0],role.baseValueAy[1],id);
      $('#skills').replaceChildren();$('#equipment').replaceChildren();$('#equipment-attrs').replaceChildren();
      $('#save-equipment').disabled=true;$('#equipment-empty').hidden=true;
      base();progression();$('#editor').hidden=false;
      A.selectRole(role.serverID,role.roleID);
      $('#role-info').textContent='角色 #'+role.roleID+' · 存档修订 '+role.revision+' · 管理修订 '+role.adminRevision;
      dirty=gearDirty=false;showPanel();
    }catch(error){if(seq===generation){$('#role-info').textContent='角色读取失败';A.status('#page-status',error.message,true);}}
  }
  async function enter(){
    const [next,all]=await Promise.all([A.api('/api/catalog?view=base'),A.api('/api/roles')]);
    catalog=next;
    const roles=all.filter(r=>!r.creationPending),requested=A.state.role?String(A.state.role):null;
    roleID=(requested?roles.find(row=>String(row.roleID)===requested):roles[0])?.roleID??null;
    A.options($('#accounts'),roles.map(row=>({id:row.roleID,name:caption(row.account,row.name,row.roleID)})));
    $('#accounts').value=roleID??'';$('#role-empty').hidden=!!roles.length;$('#refresh').disabled=!roleID;
    if(roleID)await load();
    else $('#role-info').textContent=roles.length?'原角色已不在本服，请重新选择。':'当前服暂无角色';
  }
  $('#accounts').onchange=async()=>{
    if((dirty||gearDirty)&&!confirm('切换角色会放弃未保存的修改，继续？')){$('#accounts').value=roleID;return;}
    roleID=Number($('#accounts').value);$('#refresh').disabled=false;
    const url=new URL(location.href);url.searchParams.set('role',roleID);history.replaceState(null,'',url.pathname+url.search);
    dirty=gearDirty=false;await load();
  };
  const reload=()=>{if(!(dirty||gearDirty)||confirm('重新读取会放弃未保存的修改，继续？'))load();};$('#refresh').onclick=reload;$('#discard').onclick=reload;
  for(const button of $$('[data-tab]'))button.onclick=()=>{for(const tab of $$('[data-tab]')){tab.setAttribute('aria-selected',String(tab===button));tab.tabIndex=tab===button?0:-1;}for(const panel of $$('[data-panel]'))panel.hidden=panel.dataset.panel!==button.dataset.tab;showPanel();};
  $('.tabbar').addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const tabs=$$('[data-tab]'),index=tabs.indexOf(document.activeElement);if(index<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus();});
  $('#skill-search').oninput=filterSkills;$('#skill-filter').onchange=filterSkills;
  function batch(learned){try{const level=M.integer($('#batch-level').value,'批量等级',0,999);let count=0;for(const row of $$('.skill-row')){const input=row.querySelector('[data-skill]');if(learned?!(role.skillMap[input.dataset.skill]?.[0]>0):row.hidden)continue;input.value=level;count++;}dirty=!!count||dirty;$('#batch-status').textContent='已修改 '+count+' 门武学，点击“保存角色”提交。';}catch(error){$('#batch-status').textContent=error.message;}}
  $('#batch-visible').onclick=()=>batch(false);$('#batch-learned').onclick=()=>batch(true);
  $('#equipment').onchange=()=>{
    if(gearDirty&&!confirm('切换装备会放弃未保存的装备属性，继续？')){$('#equipment').value=gearID;return;}
    equipmentFields();
  };
  async function save(button,fn){
    if(button===$('#save')&&gearDirty&&!confirm('保存角色会放弃未单独保存的装备属性，继续？'))return;
    await A.run(button,'#role-status',async()=>{
      A.state.saving=true;
      const unlock=A.lock($('#page-content'));
      try{
        const saved=await fn();
        if(!saved){dirty=false;return A.status('#role-status','没有需要保存的修改。');}
        await load(saved);
        A.status('#role-status','已保存，请玩家在游戏中重新读档。');
      }finally{unlock();A.state.saving=false;}
    });
    $('#save-equipment').disabled=!equipment.length;
  }
  $('#save').onclick=()=>save($('#save'),async()=>{const values=Object.fromEntries($$('#base-fields [name]').map(input=>[input.name,input.value]));Object.assign(values,{school:$('#school').value,seniorSchool:$('#senior-school').value,realm:$('#realm').value,appearanceGrade:$('#appearance').value,spouse:$('#spouse').value,psych:$('#psych').value,resetMeridians:$('#reset-meridians').checked});const p={rounds:$('#rounds').value,firstLifeName:$('#first-life-name').value};for(const key of ['blood','cultivation','random'])p[key]=$$('[data-progression="'+key+'"]').map(input=>input.value);const skills=Object.fromEntries($$('[data-skill]').map(input=>[input.dataset.skill,input.value]));const data=M.rolePatch(role,values,skills,p);
    if(Object.keys(data).length===1)return;
    return A.api('/api/role?view=editor',{role:roleID,method:'PATCH',data});});
  $('#save-equipment').onclick=()=>{
    if(dirty&&!confirm('装备将单独保存并重新读取角色，其他未保存的角色修改会被放弃，继续？'))return;
    save($('#save-equipment'),async()=>{
      const eq=equipment.find(row=>String(row.id)===gearID);
      if(!eq)throw Error('请选择装备');
      const attrs={};
      for(const row of $('#equipment-attrs').children){
        const key=row.querySelector('.attr-type').value;
        if(Object.hasOwn(attrs,key))throw Error('装备属性种类不能重复');
        const value=M.integer(row.querySelector('.attr-strength').value,'装备属性',1,1e9);
        attrs[key]=key==='19'?[Number(row.querySelector('.attr-skill').value),value]:value;
      }
      return A.api('/api/equipment?view=editor',{role:roleID,method:'PATCH',data:{
        id:eq.id,attrs,adminRevision:equipmentRevision,equipmentVersion:eq.equipmentVersion,
      }});
    });
  };
  A.requireAdmin(enter);
})();
