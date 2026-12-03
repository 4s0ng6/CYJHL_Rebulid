export function installFiveSchoolGrasp({req,S}) {
  if(S.fiveSchoolGrasp)return S.fiveSchoolGrasp;
  const data=globalThis.MapleFiveSchoolData;
  const native=globalThis.MapleNativeSchoolData;
  const four=globalThis.MapleFourSchoolData;
  const final=globalThis.MapleFinalGrasp;
  const customSchool=id=>data.school(id)||four?.school(id)||final?.school(id);
  if(!data)throw Error('七门领悟配套配置未加载');
  const overlay=data.install(req),model=req('SkillKnackModel').SkillKnackModel;
  const cf=req('CFMgr'),lang=req('LangMgr');
  const finalEnabled=()=>final&&cf.dic.localFinalGraspVersion===final.VERSION;
  const finalPanels=new Map((final?.spec.panel||[]).map(panel=>[panel.id,panel]));
  const original={doSkillGrasp:model.doSkillGrasp,getSkillDescription:model.getSkillDescription};
  const requests=new Map();
  function requestID(){
    if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();
    if(globalThis.crypto?.getRandomValues){
      const bytes=new Uint8Array(16);globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    }
    throw Error('客户端缺少安全请求标识生成能力，请更新配套客户端');
  }
  const grasp=function(id,quality){
    if(!customSchool(id))return original.doSkillGrasp.apply(this,arguments);
    const current=this.getSkillQuality(Number(id));
    if(!this.checkSkillGraspLevel(Number(id),current))return;
    // Re-clicking/retrying the same observed stage uses the same transaction ID.
    // The response updates the native model before a later stage can be sent.
    const key=[S.roleID??req('RoleBaseInfo').RoleBaseInfo.roleID,S.lifeEpoch||0,Number(id),current].join(':');
    if(!requests.has(key))requests.set(key,requestID());
    req('NetMgr').NetMgr.http.sendRequest(req('HttpConst').HttpConst.SKILL_GRASP,{
      skillId:Number(id),expectedQuality:current,localGraspID:requests.get(key)
    });
  };
  const description=function(id,quality,unknown){
    const projected=finalEnabled()&&finalPanels.has(Number(id));
    if((!customSchool(id)&&!projected)||!quality)return original.getSkillDescription.apply(this,arguments);
    const row=this.getQualitySkill(id,quality);
    if(!row)return original.getSkillDescription.apply(this,arguments);
    // Show the acquired tier, using exactly the same thirteen fields and
    // localized headings as ShowSkillUI1 and the original upgrade comparison.
    return row.skill_quality_LvUP_des.split(',').flatMap((value,index)=>{
      if(value==='0'||value==='')return [];
      const title=lang.getText(this.getAttriName(index,row.group));
      const detail=unknown?'???':this.checkAttriNumber(value)?lang.getText(value):value;
      return [title+detail+'\r\n'];
    }).join('');
  };
  model.doSkillGrasp=grasp;model.getSkillDescription=description;
  const undoUI=[];
  function wrapUI(proto,key,render){
    const previous=proto[key];
    const replacement=function(...args){return render.call(this,previous,args);};
    proto[key]=replacement;undoUI.push(()=>{if(proto[key]===replacement)proto[key]=previous;});
  }

  // The native skill list, illustration and upgrade comparison share this
  // reader. Keep the stage rows independent of the logged-in role's slots.
  const swordKnack=final?.group('tjSword5');
  const swordPanel=finalPanels.get(swordKnack?.schoolID);
  if(swordPanel)wrapUI(model,'getQualitySkill',function(previous,args){
    const row=previous.apply(this,args),[id,quality]=args;
    if(!finalEnabled()||Number(id)!==swordKnack.schoolID||!row||
      Number(quality)!==swordKnack.stage||Number(this.getSkillQuality(id))!==swordKnack.stage)return row;
    const slots=this.getSkillKnack(id);
    if(!Array.isArray(slots))return row;
    const grade=Math.max(0,...slots.map(knack=>swordKnack.trickIDs.indexOf(Number(knack))+1));
    const panel=swordPanel.equippedAttributes.find(view=>view.equippedAttributeGrade===grade);
    return panel?{...row,skill_quality_LvUP_des:panel.effectiveAttributeSummary}:row;
  });

  function accuracy(actor,skillID=actor?.attackSkillEquipped){
    const p=cf.localFiveSchoolCombat?.nativeSchool?.param(actor,'rulaiAccuracy');
    if(!p||!native?.families[1085].includes(Number(skillID)))return null;
    const base=Math.floor(actor.hitChance.finalValue);return {base,bonus:p.hit,total:base+p.hit};
  }
  const property=req('PropertyUI').PropertyUI,detailVersions=new WeakMap();
  if(property)wrapUI(property.prototype,'setBaseInfo',function(previous,args){
    const result=previous.apply(this,args),value=accuracy(req('UserModel').UserModel.entity);
    const label=this.hitChanceLabel?.getComponent(cc.Label);
    if(value&&label)label.string+='＋'+value.bonus;
    return result;
  });
  const illustration=req('ShowSkillUI1').ShowSkillUI1;
  function detail(panel,id){
    if(panel.rogueState)return;const value=accuracy(req('UserModel').UserModel?.entity,id);if(!value)return;
    panel.desLabel.string+='\n领悟命中＋'+value.bonus+'点';
  }
  if(illustration){
    wrapUI(illustration.prototype,'setData',function(previous,args){const generation=(detailVersions.get(this)||0)+1;detailVersions.set(this,generation);const result=previous.apply(this,args),render=()=>{if(detailVersions.get(this)===generation)detail(this,args[0].skillid);};if(result?.then)return result.then(value=>{render();return value;});render();return result;});
    wrapUI(illustration.prototype,'labelAnim',function(previous,args){const generation=(detailVersions.get(this)||0)+1;detailVersions.set(this,generation);const result=previous.apply(this,args),render=()=>{if(detailVersions.get(this)===generation)detail(this,args[1]);};if(this.scheduleOnce)this.scheduleOnce(render,.25);else render();return result;});
  }
  const panel=req('BattlePlayerPanel').BattlePlayerPanel.prototype;
  if(native||four||final)wrapUI(panel,'findBuffs',function(previous,args){
    const result=previous.apply(this,args);
    if(native&&[native.VERSION,native.PREVIOUS_VERSION].includes(cf.dic.localNativeSchoolVersion))native.projectStates(...args);
    if(four&&cf.dic.localFourSchoolVersion===four.VERSION)four.projectStates(...args);
    if(finalEnabled()){
      const [positive,negative,actor]=args;
      final.projectStates(positive,negative,actor,cf.localFiveSchoolCombat?.finalGrasp?.bag(actor));
    }
    return result;
  });

  const timedBuffs=new Set([
    ...Object.values(data.buffIDs),...Object.values(native?.ids||{}),
    ...Object.values(four?.ids||{}),...Object.values(final?.ids||{}),
  ]);
  // Multiplayer inspection keeps the original [id, count, rounds, dot] row.
  // Infinite states use the original brackets when the clock is absent.
  const infiniteBuffs=new Set([data.buffIDs.huifeng,native?.ids.shazhen,four?.ids.chuanzhen,
    final?.ids.yuanzhuan,final?.ids.chuanzhen,final?.ids.swordGrowth]);
  function displayState(id,count,turns,localInfinite){
    id=Number(id);
    if(!timedBuffs.has(id))return null;
    const cfg=cf.getItem(id,'buff')||data.buffs[id];
    if(!cfg?.Name)return null;
    const infinite=localInfinite??infiniteBuffs.has(id);
    const remaining=!infinite&&Number.isSafeInteger(turns)&&turns>0&&turns<9999?turns:'';
    const layers=count>0&&(count>1||cfg.diejia>1||id===native?.ids.shazhen)?count:0;
    return {cfg,name:lang.getText(cfg.Name),infinite,remaining,layers};
  }
  function stateLabel({name,infinite,remaining,layers},multiplayer){
    const stack=layers?'*'+layers:'';
    if(multiplayer)return infinite?'【'+name+stack+'】':'【'+name+remaining+'】'+stack;
    return '['+name+remaining+']'+stack;
  }
  function addLabel(labels,before,after){
    if(!labels.has(before))labels.set(before,[]);
    labels.get(before).push(after);
  }
  function stateDetail(row){
    const value=Number.isFinite(row?.localValue)?'累计伤害提高'+Number(row.localValue.toFixed(2))+'%':'';
    return [row?.localDescriptionSuffix,value].filter(Boolean).join('\n');
  }
  wrapUI(panel,'genStateEffectDes',function(previous,args){
    const text=previous.apply(this,args),labels=new Map();
    for(const row of args[0]){
      const state=displayState(row.id,row.ovrlp,row.rl,row.localInfinite);
      if(!state)continue;
      const label=previous.call(this,[row],args[1]);
      if(label)addLabel(labels,label,stateLabel(state,false));
    }
    // Let the original summary select, order and cap the visible rows.
    return text.replace(/\[[^\]]+\](?:\*\d+)?/g,label=>labels.get(label)?.shift()??label);
  });
  wrapUI(req('BuffUI').default.prototype,'onRefreshEvent',function(previous,args){
    const result=previous.apply(this,args),row=this.buffs[args[1]];
    const state=row&&displayState(row.id,row.ovrlp,row.rl,row.localInfinite),detail=stateDetail(row);
    if(state||detail){
      const label=args[0].getChildByName('numLabel').getComponent(cc.Label);
      if(state){
        const layers=state.layers?lang.getText(5057).replace('[1]',state.layers):'';
        const clock=state.infinite?'持续时间无限':state.remaining?'剩余'+state.remaining+lang.getText(5056):'';
        label.string=[layers,clock].filter(Boolean).join(' ');
      }
      if(detail)label.string=[label.string,detail].filter(Boolean).join('\n');
    }
    return result;
  });
  wrapUI(req('MpPlayerInfo').MpPlayerInfo.prototype,'setStatus',function(previous,args){
    const first=this.content.children.length,result=previous.apply(this,args),labels=new Map();
    for(const [id,count,turns] of args[6].se){
      if(count<=0)continue;
      const state=displayState(id,count,turns),detail=stateDetail(args[6].localStateDetails?.[id]);
      if(!state&&!detail)continue;
      const cfg=state?.cfg||cf.getItem(id,'buff'),name=state?.name||lang.getText(cfg.Name);
      const stack=cfg.diejia?'*'+count:'';
      let before='【'+name+turns+'】'+stack;
      if(cfg.round===9999)before='【'+name+'】';
      if(cfg.round===99999)before='【'+name+stack+'】';
      addLabel(labels,before,[state?stateLabel(state,true):before,detail].filter(Boolean).join('\n'));
    }
    for(const child of this.content.children.slice(first)){
      const label=child.getChildByName('item').getComponent(cc.Label);
      const text=labels.get(label.string)?.shift();
      if(text!==undefined)label.string=text;
    }
    return result;
  });
  const installed={data,overlay,accuracy,uninstall(){
    if(model.doSkillGrasp===grasp)model.doSkillGrasp=original.doSkillGrasp;
    if(model.getSkillDescription===description)model.getSkillDescription=original.getSkillDescription;
    for(const undo of undoUI.reverse())undo();
    overlay.uninstall();requests.clear();
    if(S.fiveSchoolGrasp===installed)delete S.fiveSchoolGrasp;
  }};
  S.fiveSchoolGrasp=installed;
  return installed;
}

