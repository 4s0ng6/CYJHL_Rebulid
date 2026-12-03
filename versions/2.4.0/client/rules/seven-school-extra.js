(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installSevenSchoolExtra=factory;})(function install(req,data){
 'use strict';
 const H=req('CFMgr').localFiveSchoolCombat;if(!H)throw Error('七门领悟战斗桥接尚未安装');if(H.extraInstalled)return H;H.extraInstalled=true;
 const ids=data.buffIDs,DS=req('DataSkill').prototype,dq=[1086,1129,2081,2082],tz=[1092,1135,1136,2834],book=[1123,1353,1354,1355,1356];
 const params=(actor,key)=>{const q=H.grade(actor,key);return q?H.parameters(key,q,data.group(key).params[q-1]):null;};
 const bag=actor=>H.state(actor).extra||(H.state(actor).extra={});
 const active=(c,list)=>c?.active&&list.includes(c.skillID);
 function excluded(actor){return book.includes(Number(actor.neigongSkillID))||actor.neigongSkillID===1116&&!!H.grade(actor,'qingshan');}
 function link(actor){if(actor.neigongSkillID===1116){const p=params(actor,'qingshan');if(p)return {key:'qingshan',...p,immunity:[2682,2679]};}if(actor.neigongSkillID===1119){const p=params(actor,'anluo');if(p)return {key:'anluo',...p,immunity:[2682]};}return null;}
 function syncLink(actor,create=false){
  const b=bag(actor),p=link(actor),eligible=p&&!actor._unarmedWeapon&&actor.getSkillLv(1086)-actor.getSkillLv(actor.neigongSkillID)<=10&&!H.state(actor).endingBattle;
  const signature=eligible?JSON.stringify(p):null;
  if(b.link&&b.link!==signature){for(const key of ['dqImmunity','dqResist','dqReduction'])H.removeState(actor,ids[key],'qualification');b.link=null;}
  if(!create||!eligible||b.link===signature)return;
  H.addState(actor,ids.dqImmunity,{skillID:1086,dataN:p.immunity});
  H.addState(actor,ids.dqResist,{skillID:1086,dataN:[33],dataM:[p.resist]});
  H.addState(actor,ids.dqReduction,{skillID:1086,dataN:[12],dataM:[p.reduction]});b.link=signature;
 }
 // Losing the equipped inner art or its effective level removes only our
 // references immediately, before a later control/resist check can read them.
 for(const name of ['setEquippedSkill','setSkill','restEnableskillGrasp'])H.wrap(req('BattleEntity').prototype,name,function(original,args){const result=original.apply(this,args);if(this.battleSystem)syncLink(this);return result;});
 H.wrap(DS,'get',function(original,args){
  const result=original.apply(this,args),actor=this.owner;if(!actor)return result;
  if(args[0]==='Group'&&dq.includes(this.id)){syncLink(actor);const p=link(actor);if(p)return [...result,actor.neigongSkillID+':'+p.match];}
  if(args[0]!=='Cost')return result;
  const c=H.current(actor);if(c&&!c.active)return result;
  if(this.id===2081){const p=params(actor,'qiushui');if(p)return result*(1-p.costReduction/100);}
    if(!H.additions()&&this.id===1136&&H.getState(actor,4819)){const p=params(actor,'shouzhan');if(p)return result*(1-p.costReduction/100);}
  if([1135,2834].includes(this.id)&&H.getState(actor,ids.yushi)){const p=params(actor,'yushi');if(p)return result*(1-p.costReduction/100);}
  return result;
 });
 H.wrap(req('StatusEffectFactory'),'createStatusEffect',function(original,args){const s=original.apply(this,args);if(!H.additions()||s.id!==ids.yushi)return s;
  const apply=s.apply,dispose=s.dispose;
  s.apply=function(){apply.call(this);const p=H.parameters('yushi',this.localFivePower,{});this.localYushiResistance=new(req('RawBonus'))(p.nerfResistance||0);this.target.id2AttributeDic[33].addRawBonus(this.localYushiResistance);};
  s.dispose=function(){try{return dispose.call(this);}finally{if(this.localYushiResistance)this.target.id2AttributeDic[33].removeRawBonus(this.localYushiResistance);this.localYushiResistance=null;}};return s;
 });
 H.wrap(req('BattleEntity').prototype,'immuneSE',function(original,args){if(H.additions()&&args[0]?.Effect===3&&params(this,'yushi')&&H.getState(this,ids.yushi)){args[0].localFiveImmunity={immune:true,resisted:false};if(args[1])args[1].type=0;return true;}return original.apply(this,args);});
 H.wrap(DS,'dmgAlgorithm',function(original,args){
  const target=args[0],p=H.additions()&&params(target,'shouzhan');
  if(!p||!H.getState(target,4819)||this.owner===target||args[1].get('SpecialLogic')===1)return original.apply(this,args);
  const bonus=new(req('RawBonus'))(p.foldedR2);target.finalDmgRd2.addRawBonus(bonus);try{return original.apply(this,args);}finally{target.finalDmgRd2.removeRawBonus(bonus);}
 });
 // A feat view changes only the MP base term. Original physical typing,
 // level growth, defense curve and every subsequent multiplier stay native.
 H.wrap(req('Feat').prototype,'get',function(original,args){
  const ds=this.dataSkill,actor=ds?.owner,key=args[0],value=original.apply(this,args);
  if(!actor||actor.attackSkillEquipped!==1092||H.grasp(actor,1092)?.rare!==3||!tz.includes(ds.id)||!/^Attribute[123]AddDamege$/.test(key))return value;
  if(value?.[0]===6)return [6,50];
  if(key==='Attribute3AddDamege'&&!value?.length){for(const n of [1,2])if(original.call(this,'Attribute'+n+'AddDamege')?.[0]===6)return value;return [6,50];}
  return value;
 });
 H.wrap(req('Ef174').prototype,'oppTurnUpdate',function(original,args){const result=original.apply(this,args);if([2688,2690].includes(this.id))syncLink(this.target,true);return result;});
 // Only 2659's own disposal branch may suppress 2682 -> 2866. Enemy
 // controls and other Effect189 instances retain their native cleanup.
 H.wrap(req('BattleEntity').prototype,'removeStatusEffect',function(original,args){const s=args[0],b=bag(this),previous=b.sadEnding;if(s?.id===2659)b.sadEnding=s;try{return original.apply(this,args);}finally{b.sadEnding=previous;}});
 H.wrap(req('Ef189').prototype,'dispose',function(original,args){const parent=bag(this.target).sadEnding;if(this.id===2682&&parent?.sideEffects.includes(this)&&params(this.target,'aier')&&!excluded(this.target)&&!H.state(this.target).endingBattle)return;return original.apply(this,args);});
 // Spell62 semantics: an additive FinalBonus on defense, scoped to this
 // damage calculation, always removed even when native calculation throws.
 H.wrap(DS,'dmgAlgorithm',function(original,args){const c=H.current(this.owner),p=params(this.owner,'poxiao');if(!active(c,[2834])||c.dSkill!==this||!p)return original.apply(this,args);const defense=args[0].defense,bonus=new(req('FinalBonus'))(0,-p.ignoreDefense/100);defense.addFinalBonus(bonus);try{return original.apply(this,args);}finally{defense.removeFinalBonus(bonus);}});
 H.subscribe({
  battleStart(e){if(H.additions()){const p=params(e.actor,'poxiao');if(p)e.actor.usID2CD[2834]=p.initialCD;}},
  cleanup(e){syncLink(e.actor);const s=H.getState(e.actor,ids.yushi);if(e.reason==='battle'||e.actor.isDead||!params(e.actor,'yushi')||H.additions()&&s&&s.localFivePower!==H.grade(e.actor,'yushi'))H.removeState(e.actor,ids.yushi,'cleanup');},
  actionStart(e){syncLink(e.actor);},
  stateBeforeAdd(e){syncLink(e.target);},
  castStart(e){const c=e.cast,a=e.actor;c.extra={};syncLink(a);
   if(active(c,[1086,1129])&&!excluded(a)){const p=params(a,'qingshen');if(p)c.extra.qingshen=(H.getState(a,2659)?p.sadDamage:p.damage)/100;}
   if(active(c,[1135])&&H.getState(a,4820))c.extra.shouzhan=params(a,'shouzhan');
   if(!H.additions()&&active(c,[1136])&&H.getState(a,4819))c.extra.folded=params(a,'shouzhan');
   if(active(c,[1135,2834])&&H.getState(a,ids.yushi))c.extra.yushi=params(a,'yushi');
  },
  // Lock the defender's emotional phase once per whole active enemy action.
  targetStart(e){const c=e.cast;if(!c?.active||e.actor===e.target)return;c.action.sadDefense||=new Map();if(!c.action.sadDefense.has(e.target))c.action.sadDefense.set(e.target,!!H.getState(e.target,2659));},
  stateAdded(e){if(e.buffID===2857&&active(e.cast,[2081])&&params(e.caster,'qiushui'))e.state.cantBeDispersed=true;},
  castEnd(e){const c=e.cast;if(active(c,[1136])&&params(e.actor,'yushi'))H.addState(e.actor,ids.yushi,{turns:3,power:H.grade(e.actor,'yushi'),skillID:1136});if(!H.additions()&&c.extra?.yushi)H.removeState(e.actor,ids.yushi);},
  hitRate(e){let p=dq.includes(e.skillID)?params(e.actor,'duanqingAccuracy'):tz.includes(e.skillID)?params(e.actor,'tanzhiAccuracy'):null;if(p)e.add+=p.hit;
   const c=e.cast;if(!c?.active||c.dSkill!==e.dSkill||e.kind!=='active')return;
   if(e.skillID===2081&&(p=params(e.actor,'qiushui')))e.add+=p.hit;
   if(e.skillID===1092&&(p=params(e.actor,'tanwu')))e.add+=p.hit;
   if(c.extra?.folded)e.add+=c.extra.folded.hit;
   if(H.additions()){if(c.extra?.shouzhan)e.add+=c.extra.shouzhan.hit;if(c.extra?.yushi)e.add+=c.extra.yushi.hit;}
  },
  pozhao(e){const p=dq.includes(e.skillID)?params(e.actor,'duanqingAccuracy'):tz.includes(e.skillID)?params(e.actor,'tanzhiAccuracy'):null;if(p)e.add+=p.parry;},
  qualification(e){const p=params(e.actor,'duanqingAccuracy')||params(e.actor,'tanzhiAccuracy');if(p){e.hit+=p.hit;e.parry+=p.parry;}},
  damage(e){const c=e.cast;if(!c?.active||c.dSkill!==e.dSkill||e.kind!=='active')return;const x=c.extra||{};if(x.qingshen&&!excluded(e.actor))e.add+=x.qingshen;if(x.shouzhan)e.add+=x.shouzhan.damage/100;if(x.yushi)e.add+=x.yushi.damage/100;
   const p=e.skillID===1092?params(e.actor,'tanwu'):e.skillID===2834?params(e.actor,'poxiao'):null;if(p)e.add+=p.damage/100;
  },
  directDamage(e){syncLink(e.target);const c=e.cast,p=params(e.target,'aier');if(!p||excluded(e.target)||e.actor===e.target||e.feat.get('SpecialLogic')===1||!['active','append'].includes(e.kind)||c?.action?.kind!=='active')return;
   const map=c.action.sadDefense||(c.action.sadDefense=new Map());if(!map.has(e.target))map.set(e.target,!!H.getState(e.target,2659));if(!map.get(e.target))e.multiplier*=1-p.reduction/100;
  }
 });
 H.syncDuanqingLink=syncLink;
 return H;
});
