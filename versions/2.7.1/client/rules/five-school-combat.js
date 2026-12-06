(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installFiveSchoolCombat=factory;})(function install(req,data){
 'use strict';
 const cf=req('CFMgr');if(cf.localFiveSchoolCombat)return cf.localFiveSchoolCombat;
 const Entity=req('BattleEntity').prototype,WorldEntity=req('MainPlayerEntity'),BS=req('BattleSystem').prototype,Skill=req('Skill').prototype,DS=req('DataSkill').prototype,SF=req('StatusEffectFactory');
 const bags=new WeakMap(),subscriptions=[],casts=[],methods=[],stateContexts=new WeakMap();let serial=0,kind=null,ending=null,direct=null,installed=true;
 function equipped(actor,read){return actor.withEquippedGrasp?actor.withEquippedGrasp(read):read();}
 function equipmentRule(rule){return (actor,...args)=>equipped(actor,()=>rule(actor,...args));}
 function emit(name,event){if(!installed)return event;for(const handlers of subscriptions)if(handlers[name])handlers[name](event);return event;}
 function state(actor){let b=bags.get(actor);if(!b){b={turn:0,action:null,classic:{},advanced:{},timed:new Set(),equipped:null};bags.set(actor,b);}return b;}
 function current(actor){for(let i=casts.length-1;i>=0;i--)if(!actor||casts[i].actor===actor)return casts[i];return null;}
 function qualifiedStage(school,stage,required=1){
  const row=cf.dic.skill?.[school];
  return Number.isInteger(stage)&&stage>=Math.max(required,cf.dic.localGraspFirstStage?.[school]??row?.op_quality??1)&&stage<=(row?.ed_quality||3);
 }
 function grasp(actor,school){
  let owned=actor?.skillGraspData?.[school];
  // Original world actors leave an empty snapshot and keep grasp on MainSkill.
  // Read only this actor's native skills; never the logged-in model.
  // An explicit battle/replay snapshot remains authoritative, even if empty.
  if(actor instanceof WorldEntity){const skill=actor.getSkill(school);owned=skill?{rare:skill.quality,slot:skill.spellGroups?.map(group=>group.id)||[]}:null;}
  const rare=Number(owned?.rare);
  return qualifiedStage(school,rare)&&Array.isArray(owned?.slot)?{rare,slot:owned.slot}:null;
 }
 function grade(actor,school,key){if(typeof school==='string'){key=school;school=data.group(key)?.schoolID;}const owned=grasp(actor,school);if(Number(actor?.attackSkillEquipped)!==Number(school)||!owned||owned.rare<(data.group(key)?.stage||1))return 0;return data.gradeFromIds(owned.slot,key)||0;}
 function wrap(obj,key,fn){const original=obj[key];if(typeof original!=='function')return;const replacement=function(...args){return installed?fn.call(this,original,args):original.apply(this,args);};obj[key]=replacement;methods.push(()=>{if(obj[key]===replacement)obj[key]=original;});}
 function wrapGetter(obj,key,fn){const own=Object.getOwnPropertyDescriptor(obj,key);let p=obj,d=own;while(!d&&p){p=Object.getPrototypeOf(p);d=p&&Object.getOwnPropertyDescriptor(p,key);}if(!d?.get)throw Error('Missing native getter '+key);const get=function(){return installed?fn.call(this,d.get):d.get.call(this);};Object.defineProperty(obj,key,{...d,get});methods.push(()=>{if(Object.getOwnPropertyDescriptor(obj,key)?.get===get){if(own)Object.defineProperty(obj,key,own);else delete obj[key];}});}
 wrap(req('MainSkill').prototype,'addSpellGroup',function(original,args){
  const id=args[0].id,row=cf.dic.skill_Trick?.[id];
  if(row&&(data.decodeTrick(id)||row.localNativeSchool||row.localFourSchool||row.localFinalGrasp||row.localFireBlade)){
   const school=Number(this.id);
   if(!row.Trick_use_skill.includes(school)||!qualifiedStage(school,Number(this.quality),row.Trick_use_quality))return;
  }
  return original.apply(this,args);
 });
 function frame(c,extra={}){return {actor:c?.actor,target:c?.target,primary:c?.primary,action:c?.action,cast:c,skill:c?.skill,dSkill:c?.dSkill,skillID:c?.skillID,feat:c?.skill?.feat,attackIndex:c?.attackIndex??0,...extra};}
 const checkEquipment=equipmentRule(function(actor){const b=state(actor),owned=grasp(actor,actor.attackSkillEquipped),signature=JSON.stringify([actor.attackSkillEquipped,owned?.rare||0,owned?.slot||[]]);if(b.equipped===null)b.equipped=signature;else if(b.equipped!==signature){b.equipped=signature;emit('cleanup',{actor,reason:'equipment',state:b});}});
 function beginAction(actor){if(!actor)return null;return equipped(actor,()=>{checkEquipment(actor);const b=state(actor);if(b.action&&!b.action.ended)return b.action;const a={id:++serial,actor,kind:'idle',casts:[],ended:false,number:b.turn+1};b.action=a;emit('actionStart',{actor,action:a,turn:b.turn});return a;});}
 function finishAction(actor){const b=state(actor),a=b.action||beginAction(actor);if(a.ended)return;ending=actor;try{emit('actionEnd',{actor,action:a,turn:b.turn+1});b.turn++;a.ended=true;for(const s of [...b.timed]){if(actor.getStateByEffectID(s.id)!==s){b.timed.delete(s);continue;}if(s.localFiveExpires<=b.turn)removeState(actor,s.id,'expired');}}finally{ending=null;}}
 function getState(actor,id){return actor?.getStateByEffectID(Number(id))||null;}
 function rivals(actor,target){
  if(!actor||!target||actor===target)return false;
  const squad=actor.battleSystem?.sqGroupA;
  return !squad||Boolean(squad.getPlayer(actor.battleID))!==Boolean(squad.getPlayer(target.battleID));
 }
 function removeState(actor,id,reason='consume'){const s=getState(actor,id);if(s){const old=s.localFiveRemoval;s.localFiveRemoval=reason;try{actor.removeStatusEffect(s);}finally{s.localFiveRemoval=old;}}return s;}
 function retimeState(actor,s,turns){const b=state(actor);s.localFive=true;s.localFiveExpires=Number.isFinite(turns)?b.turn+turns+(b.action&&!b.action.ended?1:0):Infinity;
  s.localFiveCreationAction=b.action&&!b.action.ended?b.action.id:null;
  Object.defineProperty(s,'roundLeft',{configurable:true,get(){if(!Number.isFinite(this.localFiveExpires))return 0;const pending=b.action&&!b.action.ended&&b.action.id===this.localFiveCreationAction?1:0;return Math.max(0,this.localFiveExpires-b.turn-pending);}});
  s.updateRounds=function(){};s.round=0;s.numRounds=99999;b.timed.add(s);return s;
 }
 // Each shared armor state owns one native final defense modifier. Compare the
 // values the damage formula would read, before it applies attack-specific ignore.
 function configureArmor(s,unit){
  const Final=req('FinalBonus'),power=s.localFivePower;
  s._dn=[10];s._dm=[-power];
  s.localArmorUnit=unit;
  s.localArmorBonus=unit==='points'?new Final(-power,0):new Final(0,-power/100);
  s.apply=function(){this.target.defense.addFinalBonus(this.localArmorBonus);};
  s.dispose=function(){this.target.defense.removeFinalBonus(this.localArmorBonus);};
 }
 function retainStrongerArmor(incoming,old){
  if(!old?.localArmorBonus||old===incoming)return;
  const defense=incoming.target.defense,preview=Object.create(defense);
  preview._finalBonuses=defense._finalBonuses.map(b=>b===old.localArmorBonus?incoming.localArmorBonus:b);
  if(preview.finalValue<defense.finalValue)return;
  // Native replacement handles the refreshed clock and caster index. Keep the
  // original source, unit and modifier when the incoming result is no stronger.
  incoming.caster=old.caster;
  incoming.pSkillID=old.pSkillID;
  incoming.localFivePower=old.localFivePower;
  incoming.localArmorUnit=old.localArmorUnit;
  incoming.localArmorBonus=old.localArmorBonus;
  incoming._dm=old._dm.slice();
 }
 function addState(actor,id,options={}){const b=state(actor),old=getState(actor,id),caster=options.caster||actor,sk=options.skillID||0;
  const sharedArmor=Number(id)===data.buffIDs.suijia;
  const stronger=old&&!sharedArmor&&options.stronger!==false&&(old.localFivePower||0)>(options.power||0),s=SF.createStatusEffect(Number(id),caster,actor,sk);
  if(options.dataN)s._dn=options.dataN.slice();if(options.dataM)s._dm=options.dataM.slice();
  if(stronger){s._dn=old._dn?.slice();s._dm=old._dm?.slice();}
  s.localFivePower=stronger?old.localFivePower:(options.power||0);s.numOverlap=options.stacks??1;s.localFive=true;
  if(sharedArmor)configureArmor(s,options.armorUnit||'percent');
  if(Number.isFinite(options.turns))s.localFiveExpires=b.turn+options.turns+(b.action&&!b.action.ended?1:0);else s.localFiveExpires=Infinity;
  s.localFiveCreationAction=b.action&&!b.action.ended?b.action.id:null;
  Object.defineProperty(s,'roundLeft',{configurable:true,get(){if(!Number.isFinite(this.localFiveExpires))return 0;const pending=b.action&&!b.action.ended&&b.action.id===this.localFiveCreationAction?1:0;return Math.max(0,this.localFiveExpires-b.turn-pending);}});
  // The native state remains visible and dispellable; its clock belongs to own actions.
  s.updateRounds=function(){};s.round=0;s.numRounds=99999;
  // stacks is an absolute count. Native temporary overlap would otherwise add
  // the previous count again; retain native immunity checks and replacement.
  const oldReason=old?.localFiveRemoval;if(old)old.localFiveRemoval='replace';
  Object.defineProperty(s,'isTemporary',{configurable:true,value:false});let applied;
  try{applied=actor.addStatusAtOnce(s);}finally{delete s.isTemporary;if(old)old.localFiveRemoval=oldReason;}
  if(applied){b.timed.add(s);return s;}return null;
 }
 const H=cf.localFiveSchoolCombat={data,req,equipmentRule,subscribe(h){subscriptions.push(h);return()=>{const i=subscriptions.indexOf(h);if(i>=0)subscriptions.splice(i,1);};},emit,state,current,grasp,grade,beginAction,finishAction,addState,getState,removeState,rivals,rand:actor=>actor.battleSystem.getRand(),
  uninstall(){installed=false;for(const undo of methods.reverse())undo();delete cf.localFiveSchoolCombat;},wrap,wrapGetter,retimeState,
  additions:()=>cf.dic.localGraspAdditionsVersion==='grasp-additions-v1',
  parameters:(key,quality,fallback)=>cf.dic.localGraspParams?.[key]?.[quality-1]||fallback,
  withKind(value,fn){const old=kind;kind=value;try{return fn();}finally{kind=old;}},frame};
 wrap(Entity,'start',function(original,args){bags.delete(this);const result=original.apply(this,args);checkEquipment(this);emit('battleStart',{actor:this});return result;});
 wrap(Entity,'end',function(original,args){state(this).endingBattle=true;emit('cleanup',{actor:this,reason:'battle',state:state(this)});try{return original.apply(this,args);}finally{bags.delete(this);}});
 for(const name of ['setEquippedSkill','restEnableskillGrasp'])wrap(Entity,name,function(original,args){const result=original.apply(this,args);if(this.battleSystem)checkEquipment(this);return result;});
 wrap(Entity,'action',function(original,args){const action=beginAction(this),previous=action.automatic;action.automatic=true;try{return original.apply(this,args);}finally{action.automatic=previous;}});
 for(const name of ['castSkill','breathe','usePotion','attackerCheck'])wrap(BS,name,function(original,args){const actor=this.attacker;if(actor&&!this.over)beginAction(actor);const old=kind;if(name==='usePotion')kind='item';else if(name==='castSkill')kind=args[5]||actor?.shipoActionState||actor?.specialShipoActionState?'shipo':args[2]?'item':'active';try{return original.apply(this,args);}finally{kind=old;}});
 for(const [method,value]of [['castSkillAppend','append'],['partnerCastSkill','partner']])wrap(BS,method,function(original,args){return H.withKind(value,()=>original.apply(this,args));});
 for(const method of ['counterAtk','specialcounterAtk'])wrap(Skill,method,function(original,args){return H.withKind('counter',()=>original.apply(this,args));});
 // Native turnStart is post-action. It is a fallback for group movement/pass, not the recovery hook.
 wrap(BS,'turnStart',function(original,args){beginAction(this.attacker);return original.apply(this,args);});
 wrap(BS,'turnEnds',function(original,args){const actor=this.attacker,previous=this.localFiveEnding;beginAction(actor);this.localFiveEnding=actor;try{return original.apply(this,args);}finally{this.localFiveEnding=previous;}});
 // Target queued effects settle after attacker.updateTurn. Finish before the
 // death/switch/next-actor recursion, but after both sides' pending states.
 wrap(BS,'HandleTurnData',function(original,args){const actor=this.localFiveEnding;if(actor&&!state(actor).action?.ended)finishAction(actor);return original.apply(this,args);});
 wrap(Skill,'runTurn',function(original,args){const actor=args[0],target=args[1],b=state(actor),auxiliary=kind==='partner'||this.isPartentSkill,
   action=auxiliary?(casts[casts.length-1]?.action||{id:++serial,actor,kind:'partner',casts:[],ended:true,number:b.turn}):beginAction(actor),c={actor,target,primary:target,skillID:Number(args[2]),skill:this,dSkill:actor.getSkill(Number(args[2])),action,kind:kind||'active',valid:false,attackIndex:0,hits:[]};c.active=c.kind==='active'&&!this.isPartentSkill&&!this.itemID;c.normal=c.dSkill?.get('Type1')<3;c.ultimate=!c.normal;casts.push(c);action.casts.push(c);try{const result=original.apply(this,args);c.valid=!!result;c.hits=this.btInfo?.hits||[];c.shipoed=!!this.btInfo?.shipoed;if(c.valid)emit('castEnd',frame(c,{hits:c.hits}));return result;}finally{casts.pop();}});
 wrap(Skill,'selectFeatForSkill',function(original,args){const c=current(this._performer);if(c&&c.skill===this&&!c.valid){c.valid=true;c.dSkill=this.dSkill;c.action.kind=c.active?'active':c.action.kind;c.action.skillID=c.skillID;emit('castStart',frame(c));}const result=original.apply(this,args);if(c&&c.skill===this)emit('featSelected',frame(c));return result;});
 wrap(Skill,'beforeCalculateAtk',function(original,args){const c=current(this._performer);if(c&&c.skill===this)emit('beforeAttack',frame(c));return original.apply(this,args);});
 wrap(Skill,'afterCalculateAtk',function(original,args){const result=original.apply(this,args),c=current(this._performer);if(c&&c.skill===this)emit('afterAttack',frame(c));return result;});
 for(const proto of [Skill,req('ComboSkill').prototype])for(const method of proto===Skill?['calculateAtk']:['comboCalculateAtk'])wrap(proto,method,function(original,args){const c=current(this._performer);if(!c||c.skill!==this)return original.apply(this,args);const previousTarget=c.target,previousIndex=c.attackIndex;c.target=this._rival;c.attackIndex=-1;const first=this.btInfo.hits.length;emit('targetStart',frame(c));let completed=false;try{const result=original.apply(this,args);completed=true;return result;}finally{for(const h of this.btInfo.hits.slice(first)){h.target??=c.target.battleID;h.localFiveTarget=c.target.battleID;}emit('targetEnd',frame(c,{hits:this.btInfo.hits.slice(first),completed}));c.target=previousTarget;c.attackIndex=previousIndex;}});
 wrap(DS,'testHit',function(original,args){const c=current(this.owner);if(c&&c.dSkill===this&&kind!=='counter'){c.attackIndex++;emit('attackHitTest',frame(c));args[1]=c.skill.feat;}return original.apply(this,args);});
 wrap(Skill,'doThingsWhenHit',function(original,args){const c=current(this._performer);if(c&&c.skill===this)emit('hit',frame(c));return original.apply(this,args);});
 wrap(DS,'getFDmgMult',function(original,args){const value=original.apply(this,args),c=current(this.owner),e=emit('damage',frame(c,{actor:this.owner,target:args[0],dSkill:this,skillID:this.id,kind:kind||c?.kind,add:0,value}));return value+e.add;});
 wrap(DS,'calHitCh',function(original,args){const value=original.apply(this,args),c=current(this.owner),e=emit('hitRate',frame(c,{actor:this.owner,target:args[0],dSkill:this,skillID:this.id,feat:args[1],kind:kind||c?.kind,add:0,value}));return value+e.add;});
 wrap(DS,'testParry',function(original,args){const c=current(this.owner),e=emit('pozhao',frame(c,{actor:this.owner,target:args[0],dSkill:this,skillID:this.id,add:0})),bonus=new (req('RawBonus'))(e.add);this.pozhaoBonus.addRawBonus(bonus);try{return original.apply(this,args);}finally{this.pozhaoBonus.removeRawBonus(bonus);}});
 wrap(Skill,'testShiPo',function(original,args){const actor=this._rival,e=emit('qualification',{actor,target:this._performer,cast:current(this._performer),hit:0,parry:0}),Raw=req('RawBonus'),hit=new Raw(e.hit),parry=new Raw(e.parry);actor.hitChance.addRawBonus(hit);actor.pozhao.addRawBonus(parry);try{return original.apply(this,args);}finally{actor.hitChance.removeRawBonus(hit);actor.pozhao.removeRawBonus(parry);}});
 for(const [name,event]of [['testParry','parry'],['shipoCheck','shipo']])wrap(Skill,name,function(original,args){const c=current(this._performer),e=emit(event,frame(c,{prevent:false}));if(e.prevent)return false;const result=original.apply(this,args);if(event==='shipo'&&result)emit('shipoSuccess',frame(c,{defender:this._rival}));return result;});
 wrap(DS,'doDamageAndSE',function(original,args){const c=current(this.owner),result=original.apply(this,args);emit('damageEnd',frame(c,{actor:this.owner,target:args[0],dSkill:this,skillID:this.id,feat:args[1],kind:kind||c?.kind,result}));return result;});
 wrap(DS,'doDamage',function(original,args){const c=current(this.owner),modifier=args[4];args[4]=(amount,target)=>{const value=modifier?modifier(amount,target):amount;const e=emit('directDamage',frame(c,{actor:this.owner,target:args[0],dSkill:this,skillID:this.id,feat:args[1],kind:kind||c?.kind,value,multiplier:1}));return e.value*e.multiplier;};return original.apply(this,args);});
 wrap(DS,'applyDamage',function(original,args){const previous=direct;direct={actor:this.owner,target:args[1],reflect:!!args[4],cast:current(this.owner),kind:kind||current(this.owner)?.kind,skillID:this.id,feat:args[2]};try{return original.apply(this,args);}finally{direct=previous;}});
 wrap(Entity,'applyDamage',function(original,args){const context=direct,before=this.hp.remaining,result=original.apply(this,args);if(context&&!context.reflect&&context.target===this)emit('directSettled',frame(context.cast,{...context,value:Math.max(0,before-this.hp.remaining)}));return result;});
 wrap(Entity,'dealDamage',function(original,args){if(direct&&!direct.reflect&&direct.actor===this&&direct.target===args[1])emit('directApplied',frame(direct.cast,{...direct,value:args[0]}));try{return original.apply(this,args);}finally{if(H.additions()&&args[1]?.isDead)emit('cleanup',{actor:args[1],reason:'death',state:state(args[1])});}});
 // Observe the original roll without adding, skipping, or reordering random draws.
 wrap(DS,'triggerBuff',function(original,args){const ds=this,feat=args[0],bs=this.owner.battleSystem,get=feat.get,rand=bs.getRand;let slot=0;feat.get=function(key){const value=get.call(this,key),m=/^Buff([1-5])Probability$/.exec(key);if(m)slot=Number(m[1]);return value;};bs.getRand=function(){const value=rand.apply(this,arguments);if(slot){const index=slot;slot=0;const c=current(ds.owner);emit('buffRoll',frame(c,{actor:ds.owner,target:args[1],dSkill:ds,feat,slot:index,ids:get.call(feat,'Buff'+index+'ID'),roll:100*value,chance:get.call(feat,'Buff'+index+'Probability')+(ds.skillSEChanceOffsetDic[index]||0)}));}return value;};try{return original.apply(this,args);}finally{feat.get=get;bs.getRand=rand;}});
 wrap(SF,'createStatusEffect',function(original,args){const result=original.apply(this,args),c=current(args[1]);if(c)stateContexts.set(result,{cast:c,kind:kind||c.kind,attackIndex:c.attackIndex});return result;});
 wrap(Entity,'immuneSE',function(original,args){
  const s=args[0],info=args[1]||{},reference=cf.getItem(s.id,'buff')?.localImmunityReference;
  let checked=s;
  if(reference){
   // A separate probe lets the native routine read the reference's ID, effect
   // type and per-ID immunity lists without changing this live state's ID or
   // temporarily replacing shared configuration. Attribute effects stay local.
   checked=Object.create(s);Object.defineProperty(checked,'id',{value:reference});
  }
  const result=original.call(this,checked,info);
  if(!result&&s.localArmorBonus)retainStrongerArmor(s,getState(this,s.id));
  if(reference)for(const key of ['cantBeResist','cantBeDispersed','unDebreak'])if(Object.hasOwn(checked,key))s[key]=checked[key];
  s.localFiveImmunity={immune:!!result&&info.type!==1,resisted:!!result&&info.type===1};return result;
 });
 wrap(Entity,'addStatusAtOnce',function(original,args){const s=args[0],context=stateContexts.get(s),old=getState(this,s.id),e=frame(context?.cast,{actor:s.caster,caster:s.caster,target:this,state:s,buffID:s.id,kind:context?.kind,attackIndex:context?.attackIndex,previous:old,cancel:false});emit('stateBeforeAdd',e);if(e.cancel){s.disposeSideEffects();return false;}const result=original.apply(this,args);Object.assign(e,{applied:!!result,immune:!!s.localFiveImmunity?.immune,resisted:!!s.localFiveImmunity?.resisted});emit('stateResult',e);if(result)emit('stateAdded',e);return result;});
 wrap(Entity,'removeStatusEffect',function(original,args){const s=args[0],present=getState(this,s.id)===s,result=original.apply(this,args);if(present&&getState(this,s.id)!==s){state(this).timed.delete(s);emit('stateRemoved',{actor:this,target:this,caster:s.caster,state:s,buffID:s.id,reason:s.localFiveRemoval||(s.markfordeletion()?'expired':'removed'),duringActionEnd:ending===this});}return result;});
 installClassic(H,data);
 installCrossBlade();
 return H;

 function installCrossBlade(){
  const school=2083, whirlwind=2084, slash=2085, counter=2124;
  const mark=2660, opening=2709, fixedMark=2874, ready=2706;
  const ids=data.buffIDs, values=data.values;
  const grade=(actor,key)=>H.grade(actor,school,key);
  const rule=cf.dic.localCrossBlade;
  const family=id=>[school,whirlwind,slash,counter].includes(id);
  const bag=actor=>state(actor).classic;
  const momentum=actor=>rule&&grade(actor,'huifeng')===5&&getState(actor,ids.zongheng);
  const chance=(actor,key,grades)=>grades[grade(actor,key)-1]||0;
  const activeBasic=c=>c?.active&&c.skillID===school;

  function recordConsumption(c,target,layers){
    if(!layers)return;
    const a=c.actor, q=grade(a,'huifeng');
    if(q===5&&rule){
      if(momentum(a))return;
      const counts=bag(a).marksSpent||=new WeakMap();
      const total=(counts.get(target)||0)+layers;
      counts.set(target,total);
      if(total>=rule.marksForMomentum)c.earnsMomentum=true;
    }else if(q&&layers>=2)c.returnBlade=q;
  }
  H.subscribe({
    cleanup({actor,reason}){
      const clear=reason!=='equipment', b=bag(actor);
      const insight=grade(actor,'guanxi');
      if(clear||!insight||rule&&insight===5)delete b.guanxi;
      if(clear||insight!==5)removeState(actor,ids.guanxi,'cleanup');
      if(clear||grade(actor,'huifeng')!==5){delete b.marksSpent;removeState(actor,ids.zongheng,'cleanup');}
      const returning=getState(actor,ids.huifeng);
      if(returning&&(clear||returning.localFivePower!==grade(actor,'huifeng')))removeState(actor,ids.huifeng,'cleanup');
    },
    castStart({cast:c,actor}){
      if(activeBasic(c))c.hadGuanxi=grade(actor,'guanxi')===5&&rule?!!getState(actor,ids.guanxi):!!bag(actor).guanxi;
      if(c.active&&c.skillID===whirlwind&&grade(actor,'huifeng'))
        c.returning=getState(actor,ids.huifeng)?.localFivePower;
    },
    targetStart({cast:c,actor,target}){
      // The group renderer runs beforeCalculateAtk only for its first target.
      // Each visited secondary target owns a separate native mark and cap.
      if(c.active&&c.skillID===slash&&target!==c.primary&&grade(actor,'xurui'))
        getState(target,mark)?.trigger(actor,slash);
    },
    castEnd({cast:c,actor}){
      if(c.returning)removeState(actor,ids.huifeng);
      if(c.returnBlade)addState(actor,ids.huifeng,{power:c.returnBlade});
      if(c.earnsMomentum&&!momentum(actor)){
        if(addState(actor,ids.zongheng,{power:5}))delete bag(actor).marksSpent;
      }
      if(!c.guanxiResolved)return;
      const extreme=rule&&grade(actor,'guanxi')===5;
      if(c.hadGuanxi&&(!extreme||c.guanxiFailed)){
        if(extreme)removeState(actor,ids.guanxi);
        else bag(actor).guanxi=false;
      }else if(!c.hadGuanxi&&c.guanxiFailed){
        if(extreme)addState(actor,ids.guanxi,{power:5});
        else bag(actor).guanxi=true;
      }
    },
    buffRoll(e){
      const c=e.cast, q=grade(e.actor,'guanxi');
      if(!q||!activeBasic(c)||c.attackIndex!==0||e.slot!==1||c.guanxiResolved)return;
      c.guanxiResolved=true;
      c.guanxiFailed=e.roll>=e.chance&&(e.target.getStNumLayers(mark)<5||e.target.getStNumLayers(opening)<5);
      if(c.hadGuanxi&&c.guanxiFailed&&(q===5&&rule||H.rand(e.actor)*100<values.chance[q-1]))
        for(const id of [mark,opening])req('BattleUtils').triggerState(id,e.actor,e.target,school,true);
    },
    hitRate(e){
      if(e.cast?.returning&&e.skillID===whirlwind&&e.kind==='active')e.add+=values.hit20[e.cast.returning-1];
    },
    damage(e){
      if(!family(e.skillID))return;
      if(momentum(e.actor))e.add+=rule.damageCoefficient*Number(cf.getConst(59))/100;
      if(e.cast?.returning&&e.skillID===whirlwind&&e.kind==='active')e.add+=values.pct30[e.cast.returning-1]/100;
      const consumed=e.cast?.markConsumed?.get(e.target);
      if(consumed&&e.skillID===slash&&e.kind==='active')e.add+=Math.min(5,consumed)*chance(e.actor,'duanxu',values.markDamage)/100;
    },
    damageEnd(e){
      if(!family(e.skillID)||e.actor===e.target||e.target.isDead)return;
      if(momentum(e.actor))H.penetrate(e.actor,e.target,rule.penetrationTurns,e.skillID);
      if(e.skillID===counter&&rule&&grade(e.actor,'xurui')===5)
        for(const id of [opening,mark])req('BattleUtils').triggerState(id,e.actor,e.target,counter,true);
    },
    directDamage(e){
      if(e.actor!==e.target&&e.feat.get('SpecialLogic')!==1&&getState(e.target,ready))
        e.multiplier*=1-chance(e.target,'xurui',values.pct15)/100;
    }
  });

  // ShizidaoSkill consumes the target's actual mark before dealing damage.
  wrap(req('ShizidaoSkill').prototype,'reckoningSuccess',function(original,args){
    const actor=this._performer,target=this._rival,c=current(actor),before=getState(target,mark);
    if(!c?.active||c.skillID!==slash||!before)return original.apply(this,args);
    const layers=before.numOverlap;
    (c.markConsumed||=new Map()).set(target,layers);
    const result=original.apply(this,args);
    if(getState(target,mark)===before)return result;
    recordConsumption(c,target,layers);
    const q=grade(actor,'duanxu');
    if(q===5&&rule&&layers>=rule.marksForCooldown&&!c.cooldownEarned){
      c.cooldownEarned=true;
      // Multiplayer flushes queued cooldowns between targets. A later target
      // can earn this reduction after the skill has already entered cooldown.
      if(c.cooldownStarted)actor.updateCD(slash,rule.cooldownReduction);
    }
    if(q&&layers>=5){
      const pct=values.healResist[q-1];
      addState(target,ids.duanxu,{caster:actor,skillID:slash,power:pct,turns:3,dataN:[pct],dataM:[pct]});
    }
    return result;
  });
  wrap(Entity,'addToCDByAmount',function(original,args){
    const action=state(this).action;
    if(args[0]===slash&&this._skillCD2Add.includes(slash)){
      const cast=action?.casts.find(c=>c.active&&c.skillID===slash&&!c.cooldownStarted);
      if(cast){
        cast.cooldownStarted=true;
        if(cast.cooldownEarned)args[1]=Math.max(0,args[1]-rule.cooldownReduction);
      }
    }
    return original.apply(this,args);
  });
  wrap(req('Ef191').prototype,'trigger',function(original,args){
    if(this.id!==mark||Number(args[1])!==slash)return original.apply(this,args);
    if(this.numOverlap<=0)return;
    const actor=args[0],old=getState(this.target,fixedMark)?.numOverlap||0,q=grade(actor,'xurui');
    const cap=rule&&q===5?rule.fixedMarkCap:values.markCap[q-1]||5;
    const next=SF.createStatusEffect(fixedMark,this.target,this.target,this.pSkillID);
    next.maxNumOverlap=Math.max(cap,old);
    next.numOverlap=Math.max(old,Math.min(cap,old+this.numOverlap));
    Object.defineProperty(next,'isTemporary',{configurable:true,value:false});
    try{return this.target.addStatusAtOnce(next);}finally{delete next.isTemporary;}
  });
  wrap(DS,'triggerBuff',function(original,args){
    const c=current(this.owner),feat=args[0];
    if(this.id!==school)return original.apply(this,args);
    const guaranteed=momentum(this.owner),q=grade(this.owner,'guanxi');
    if(!guaranteed&&(!q||!activeBasic(c)||c.attackIndex!==0))return original.apply(this,args);
    const get=feat.get;
    feat.get=function(key){
      const value=get.call(this,key);
      if(key!=='Buff1Probability'||!get.call(this,'Buff1ID')?.includes(mark))return value;
      return guaranteed?100:Math.min(100,value+values.pct10[q-1]);
    };
    try{return original.apply(this,args);}finally{feat.get=get;}
  });
 }

 function installClassic(H,data){
  const ids=data.buffIDs,V=data.values,F={1800:[1800,1801,1802],2083:[2083,2084,2085,2124],2559:[2559,2560,2561,2562,2563,2578,2579]},accuracy={1800:'ruyiAccuracy',2083:'shiziAccuracy',2559:'zhanshenAccuracy'};
  const bag=actor=>H.state(actor).classic,g=(actor,key)=>H.grade(actor,key),value=(key,q)=>q?V[key][q-1]:0;
  const params=(actor,key)=>H.parameters(key,g(actor,key));
  const family=(actor,id)=>F[actor?.attackSkillEquipped]?.includes(Number(id)),active=c=>c?.active,main=c=>active(c)&&c.skillID===Number(c.actor.attackSkillEquipped);
  const buff=(actor,key,q,turns,extra={})=>H.addState(actor,ids[key],{turns,power:q,...extra});
  function buddhist(actor){return g(actor,'foxin')&&[1119,1034,1117].includes(Number(actor.neigongSkillID));}
  const syncPenalty=equipmentRule(function(actor){const b=bag(actor),parent=H.getState(actor,1778),penalty=H.getState(actor,1790);if(buddhist(actor)){if(parent)b.foxinSuppressed=true;if(penalty)H.removeState(actor,1790,'foxin');}else if(b.foxinSuppressed){b.foxinSuppressed=false;if(parent&&!penalty){const s=SF.createStatusEffect(1790,parent.caster,actor,parent.pSkillID);if(actor.addStatusAtOnce(s))parent.sideEffects.push(s);}}});
  function soul(actor,count=1){const s=SF.createStatusEffect(4262,actor,actor,2559);s.numOverlap=count;actor.addStatusAtOnce(s);actor.statusTakeEffect();}
  function cleanse(actor){const states=[];for(let n=actor.statusEffects.begin();n.data;n.next())if(n.data.Type===1&&n.data.dispersable)states.push(n.data);for(const s of states)if(H.getState(actor,s.id)===s)H.removeState(actor,s.id,'cleanse');}
  wrap(DS,'applyDamage',function(original,args){
    const a=this.owner,p=params(a,'cuifeng');
    const v=p?p.lifesteal+(this.get('Type1')>=3?p.ultimateExtraLifesteal:0):0;
    if(!v||!family(a,this.id)||!H.getState(a,4265)||a===args[1]||args[4]||!(args[0]>0)||args[2]?.get('SpecialLogic')===1)return original.apply(this,args);
    const map=a.skillID2VampMultiplier,present=Object.hasOwn(map,this.id),previous=map[this.id];map[this.id]=(previous||0)+v;
    try{return original.apply(this,args);}finally{if(present)map[this.id]=previous;else delete map[this.id];}
  });
  // Only damage from the equipped halberd family enters Yuwei's final attack channel.
  wrap(DS,'dmgAlgorithm',function(original,args){
    const a=this.owner,s=H.getState(a,ids.yuwei);
    if(!s||!family(a,this.id)||!g(a,'yuwei')||args[1].get('SpecialLogic')===1)return original.apply(this,args);
    const p=H.parameters('yuwei',s.localFivePower),bonus=new(req('RawBonus'))(p.damage*s.numOverlap);
    a.finalAtkBonus.addRawBonus(bonus);
    try{return original.apply(this,args);}finally{a.finalAtkBonus.removeRawBonus(bonus);}
  });
  wrap(SF,'createStatusEffect',function(original,args){
    const s=original.apply(this,args);
    if(s.id!==ids.yuwei)return s;
    const apply=s.apply,dispose=s.dispose;
    s.apply=function(){
      apply.call(this);
      const p=H.parameters('yuwei',this.localFivePower);
      if(!p)return;
      this.localAttack=new(req('RawBonus'))(p.attack*this.numOverlap);
      this.localHit=new(req('RawBonus'))(p.hit*this.numOverlap);
      this.target.attack.addRawBonus(this.localAttack);
      this.target.hitChance.addRawBonus(this.localHit);
    };
    s.dispose=function(){
      try{return dispose.call(this);}finally{
        if(this.localAttack)this.target.attack.removeRawBonus(this.localAttack);
        if(this.localHit)this.target.hitChance.removeRawBonus(this.localHit);
        this.localAttack=this.localHit=null;
      }
    };
    return s;
  });
  wrap(DS,'doDamageAndSE',function(original,args){
    const c=current(this.owner),p=this.id===2563&&params(this.owner,'guishen');
    if(p&&active(c)&&c.dSkill===this&&kind!=='counter'){
      const target=args[0];c.armorTargets||=new Set();
      if(!c.armorTargets.has(target)){
        c.armorTargets.add(target);
        buff(target,'suijia',p.armorFlat,p.armorTurns,{caster:this.owner,skillID:this.id,armorUnit:'points'});
      }
    }
    return original.apply(this,args);
  });
  H.subscribe({
   actionStart(e){syncPenalty(e.actor);},
   cleanup(e){const b=bag(e.actor);for(const key of ['qianjun','dinghai','yuwei'])if(['battle','death','leave'].includes(e.reason)||!g(e.actor,key)||H.getState(e.actor,ids[key])?.localFivePower!==g(e.actor,key))H.removeState(e.actor,ids[key],'cleanup');for(const key of ['fanjiang'])if(['battle','death','leave'].includes(e.reason)||!g(e.actor,key))delete b[key];if(e.reason==='equipment'&&!g(e.actor,'guishen')){const s=H.getState(e.actor,4265);if(s)s.localGuishen=null;}syncPenalty(e.actor);},
   castStart(e){const c=e.cast,a=e.actor,b=bag(a);if(!family(a,c.skillID))return;
    if(main(c)&&c.skillID===1800){const q=H.getState(a,ids.qianjun);if(q&&g(a,'qianjun'))c.qianjun=q;if(b.fanjiang>0&&g(a,'fanjiang')){c.fanjiang=true;b.fanjiang--;}}
    if(active(c)&&[2559,2560,2561].includes(c.skillID)&&!H.getState(a,4265))c.action.warCast=c;
   },
   featSelected(e){if(e.cast.qianjun)e.skill.feat=e.dSkill.getFeat(180002);},
   attackHitTest(e){if(e.cast.qianjun&&e.attackIndex>0)e.skill.feat=e.dSkill.selectFeat(e.target);},
   beforeAttack(e){if(active(e.cast)&&e.skillID===2563&&g(e.actor,'guishen'))H.penetrate(e.actor,e.target,value('penetration',g(e.actor,'guishen')),2563);},
   castEnd(e){const c=e.cast,a=e.actor,b=bag(a);if(!family(a,c.skillID))return;
    if(active(c)&&c.skillID===1801&&!a.isDead&&g(a,'qianjun')){
     const p=params(a,'qianjun'),layers=H.getState(a,ids.qianjun)?.numOverlap||0;
     buff(a,'qianjun',g(a,'qianjun'),p.turns,{stacks:Math.min(p.maxStacks,layers+1)});
    }
    if(active(c)&&c.skillID===1802&&g(a,'fanjiang'))b.fanjiang=3;
    if(active(c)&&[1801,1802].includes(c.skillID)&&g(a,'dinghai'))buff(a,'dinghai',g(a,'dinghai'),3,{stacks:Math.min(2,(H.getState(a,ids.dinghai)?.numOverlap||0)+1)});
    if(c.qianjun&&H.getState(a,ids.qianjun)===c.qianjun){
     if(c.qianjun.numOverlap>1)a._sID2NLayersDic[ids.qianjun]=--c.qianjun.numOverlap;
     else H.removeState(a,ids.qianjun);
    }
   },
   stateResult(e){if(e.applied&&e.buffID===4262){const c=H.current(e.target),action=c?.action||H.state(e.target).action;if(action&&!action.ended)action.normalSoul=true;}},
   stateAdded(e){if(e.buffID===4265){e.state.localGuishen=e.previous?e.previous.localGuishen:g(e.target,'guishen');if(!e.previous&&g(e.target,'cuifeng'))cleanse(e.target);}if(e.buffID===1790&&buddhist(e.target))H.removeState(e.target,1790,'foxin');},
   stateRemoved(e){if(e.buffID===4265&&e.reason==='expired'&&e.state.round>=e.state.numRounds&&!e.target.isDead&&!e.target.battleSystem?.over&&!H.state(e.target).endingBattle){const q=g(e.target,'yuwei');if(q)buff(e.target,'yuwei',q,undefined,{stacks:(H.getState(e.target,ids.yuwei)?.numOverlap||0)+1});if(e.state.localGuishen&&g(e.target,'guishen')){const q=Math.min(e.state.localGuishen,g(e.target,'guishen'));e.state.localGuishen=null;soul(e.target,value('souls',q));}}},
   hitRate(e){if(!family(e.actor,e.skillID))return;const c=e.cast,a=e.actor,school=a.attackSkillEquipped;e.add+=value('hit20',g(a,accuracy[school]));if(buddhist(a)&&school===1800)e.add+=Math.floor(value('levelHit',g(a,'foxin'))*Math.min(a.getSkillLv(1800),a.getSkillLv(a.neigongSkillID),500)/500);},
   pozhao(e){if(family(e.actor,e.skillID))e.add+=value('parry30',g(e.actor,accuracy[e.actor.attackSkillEquipped]));},
   qualification(e){const key=accuracy[e.actor.attackSkillEquipped];if(key){e.hit+=value('hit20',g(e.actor,key));e.parry+=value('parry30',g(e.actor,key));}},
   damage(e){if(!family(e.actor,e.skillID))return;const c=e.cast,a=e.actor;if(buddhist(a))e.add+=value('staff',g(a,'foxin'))*Number(cf.getConst(59))*.01;},
   directDamage(e){if(e.actor===e.target||e.feat.get('SpecialLogic')===1)return;const c=e.cast,target=e.target;
    if(!c?.action||!['active','append'].includes(e.kind)||c.action.kind!=='active')return;
    const d=H.getState(target,ids.dinghai);if(d&&g(target,'dinghai')){c.action.dinghai||=new Map();if(!c.action.dinghai.has(target))c.action.dinghai.set(target,{state:d,grade:d.localFivePower,hit:false});e.multiplier*=1-value('pct20',c.action.dinghai.get(target).grade)/100;}
    if(g(target,'yuwei')&&H.getState(target,4265))e.multiplier*=1-params(target,'yuwei').reduction/100;
   },
   directApplied(e){const x=e.cast?.action?.dinghai?.get(e.target);if(x&&e.value>0&&e.feat.get('SpecialLogic')!==1&&['active','append'].includes(e.kind))x.hit=true;},
   actionEnd(e){const a=e.actor,action=e.action;if(action.warCast&&g(a,'zhanyi')&&!action.normalSoul&&!H.getState(a,4265)&&!a.isDead&&H.rand(a)*100<value('chance',g(a,'zhanyi')))soul(a);
    for(const [target,x]of action.dinghai||[]){const s=H.getState(target,ids.dinghai);if(x.hit&&s===x.state){if(s.numOverlap<=1)H.removeState(target,s.id);else{s.numOverlap--;target._sID2NLayersDic[s.id]=s.numOverlap;}}}
   }
  });
  wrap(req('StateTrigRandState').prototype,'takeEffect',function(original,args){if(this.id!==3946)return original.apply(this,args);const actor=this.target,c=current(actor),bonus=c?.fanjiang||bag(actor).fanjiang>0?value('pct30',g(actor,'fanjiang')):0,old=this._dm;if(bonus)this._dm=[Math.min(100,this.dataM[0]+bonus),...this.dataM.slice(1)];try{return original.apply(this,args);}finally{this._dm=old;}});
  H.wrapGetter(DS,'mpCost',function(original){const cost=original.call(this),c=current(this.owner),q=g(this.owner,'cuifeng');return q&&(!c||c.active)&&[2562,2563].includes(this.id)&&H.getState(this.owner,4265)?Math.floor(cost*(1-value('chance',q)/100)):cost;});
  wrap(Entity,'addStatusAtOnce',function(original,args){if(args[0].id===1790&&buddhist(this)){bag(this).foxinSuppressed=true;args[0].disposeSideEffects();return false;}return original.apply(this,args);});
  for(const method of ['start','setEquippedSkill','restEnableskillGrasp'])wrap(Entity,method,function(original,args){const result=original.apply(this,args);syncPenalty(this);return result;});
 }
});
