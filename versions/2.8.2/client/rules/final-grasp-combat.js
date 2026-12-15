(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installFinalGraspCombat=factory;})(function install(req,D){
 'use strict';
 const cf=req('CFMgr'),H=cf.localFiveSchoolCombat;if(!H)throw Error('Final grasp requires battle bridge');if(H.finalGrasp)return H.finalGrasp;
 const innerMatch=(actor,id)=>cf.localInnerFusionMatches?.(actor,id)??(actor.neigongSkillID===id);
 const E=req('BattleEntity').prototype,DS=req('DataSkill').prototype,Skill=req('Skill').prototype,SF=req('StatusEffectFactory'),Raw=req('RawBonus'),Final=req('FinalBonus'),ids=D.ids;
 const enabled=()=>cf.dic.localFinalGraspVersion===D.VERSION,forms=[1146,1147,1148,1748],staticBonuses=new WeakMap();
 const bag=a=>H.state(a).finalGrasp||(H.state(a).finalGrasp={}),family=(a,id)=>D.families[a?.attackSkillEquipped]?.includes(Number(id));
 const active=c=>c?.active&&c.action?.kind==='active',landed=h=>!h.dodged&&!h.parry&&!h.specialparry&&!h.contestFailed&&!h.transfer&&!h.resolved;
 function param(a,key){if(!a||!enabled())return null;const g=D.group(key);if(!g||a.attackSkillEquipped!==g.schoolID)return null;const owned=H.grasp(a,g.schoolID);if(!owned||owned.rare<Math.max(g.stage,D.schools.find(s=>s.id===g.schoolID).firstStage))return null;const q=Math.max(0,...owned.slot.map(id=>g.trickIDs.indexOf(Number(id))+1));return q?{grade:q,...g.params[q-1]}:null;}
 function tier(a){return H.grasp(a,a.attackSkillEquipped)?.rare||0;}
 function rec(c,t){c.finalTargets||=new Map();if(!c.finalTargets.has(t))c.finalTargets.set(t,{});return c.finalTargets.get(t);}
 function temporary(attr,value,fn,percent=false){if(!value)return fn();const b=percent?new Final(0,value/100):new Raw(value),add=percent?'addFinalBonus':'addRawBonus',remove=percent?'removeFinalBonus':'removeRawBonus';attr[add](b);try{return fn();}finally{attr[remove](b);}}
 const state=(a,key)=>H.getState(a,ids[key]);
 function wineRecovery(a){const p=param(a,'tangshi2');return p&&state(a,'wine')?Math.floor(a.mp.finalValue*Math.min(3,a.getSkillLv(1096)/200)*p.grade/5/100*(innerMatch(a,1120)?2:1)):0;}
 H.wrap(H,'canUseAtActionStart',function(original,args){if(original.apply(this,args))return true;const [a,id]=args,b=H.state(a),ds=a.getSkill(id);if(!enabled()||!ds||b.action&&!b.action.ended||a.isDead||a.hasEffectType(238)||a.consumeMpSate||[6,7].includes(ds.get('Type1')))return false;const healed=Math.floor(wineRecovery(a)*(1-.01*Math.min(100,a.mpHealResist.finalValue))/(1+a.getCurAutoValue()));return Math.min(a.mp.finalValue,a.mp.remaining+healed)>=ds.mpCost;});
 function add(a,t,key,p,turns,dn=[],options={}){return H.addState(t,ids[key],{caster:a,skillID:a.attackSkillEquipped,turns,power:p.grade,dataN:dn,...options});}
 function applyBonus(s,attr,value,percent=false){if(!value)return;const b=percent?new Final(0,value/100):new Raw(value);attr[percent?'addFinalBonus':'addRawBonus'](b);(s.localFinalBonuses||=[]).push([attr,b,percent]);}
 function disposeBonuses(s){for(const [attr,b,p]of s.localFinalBonuses||[])attr[p?'removeFinalBonus':'removeRawBonus'](b);s.localFinalBonuses=[];}
 function native(a,t,id,skill,turns,unresist=false,undispel=false){const s=SF.createStatusEffect(id,a,t,skill);if(turns!==undefined)s.numRounds=turns;if(unresist)s.cantBeResist=true;if(undispel)s.cantBeDispersed=true;return t.addStatusAtOnce(s)?s:null;}
 function armor(a,t,p,value){if(value>0)return add(a,t,'armor',p,3,[value],{power:value});}
 function allies(a){const bs=a.battleSystem;return Array.from(bs?.getActingGrp(a.battleID)||[]).filter(t=>t!==a&&!t.isDead);}
 function solo(a){const b=bag(a),bs=a.battleSystem;if(bs?.groupContext||bs?.isPartner||(bs?.entityAs?.length||1)>1||(bs?.entityBs?.length||1)>1)b.multiplayer=true;return !b.multiplayer;}
 function ring(a){const p=param(a,'tjSword5');if(!p||a.isDead||state(a,'yuanzhuan'))return;const count=(state(a,'yuanjin')?.numOverlap||0)+1;if(count>=3){H.removeState(a,ids.yuanjin);add(a,a,'yuanzhuan',p);}else add(a,a,'yuanjin',p,5,[],{stacks:count});}
 const clean=H.equipmentRule(function(a,reason){const ending=['battle','death','leave'].includes(reason)||a.isDead;
  const owned={yuanjin:'tjSword5',yuanzhuan:'tjSword5',swordGrowth:'tjSword4',youlin:'jinjiao4',fengcang:'jiujian2',jianxin:'jiujian5',wine:'tangshi2',guard:'tangshi3',tougu:'qishang3',humai:'qishang4',chuanzhen:'xiuju4'};
  for(const [key,g]of Object.entries(owned)){const s=state(a,key),p=param(a,g);if(s&&(ending||!p||s.localFivePower!==p.grade))H.removeState(a,s.id,'qualification');}
  const sword=param(a,'tjSword4'),b=bag(a);
  if(ending||!sword||b.swordGrade!==undefined&&b.swordGrade!==sword.grade){b.swords=0;b.swordK=0;b.missedSwords=0;}
  b.swordGrade=sword?.grade;
  if(ending){for(const [attr,bonus]of staticBonuses.get(a)||[])attr.removeRawBonus(bonus);staticBonuses.delete(a);bag(a).sword=0;}
  if(ending)for(const t of bag(a).marks||[]){const s=state(t,'neijin');if(s?.localMarks?.delete(a))refreshMarks(t,s);}
 });
 function refreshMarks(t,s){if(!s.localMarks?.size){H.removeState(t,s.id,'empty');return;}const max=Math.max(...[...s.localMarks.values()].map(m=>m.p.vulnerability));disposeBonuses(s);applyBonus(s,t.finalDmgRd2,-max);s.localFiveExpires=Math.max(...[...s.localMarks.values()].map(m=>m.until));}
 function mark(a,t,p){let s=state(t,'neijin');const entries=new Map(s?.localMarks||[]),old=entries.get(a);s=add(a,t,'neijin',p,3,[],{stronger:false});if(!s)return;entries.set(a,{p:old?.p.grade>p.grade?old.p:p,damage:old?.damage||0,until:s.localFiveExpires});s.localMarks=entries;(bag(a).marks||=new Set()).add(t);refreshMarks(t,s);}
 function explode(a,t,s){const entry=s?.localMarks?.get(a);if(!entry)return;s.localMarks.delete(a);refreshMarks(t,s);bag(a).marks?.delete(t);if(a.isDead||t.isDead)return;const amount=Math.floor(entry.damage*entry.p.recordPercent/100);if(amount>0){a.dealDamage(amount,t,0);a.battleSystem.addDotInfo({target:t,dmg:-amount});}if(!t.isDead)native(a,t,1910,1791,2);}
 function cold(a,t,p){const old=state(t,'cold'),layers=[...(old?.localCold||[]),...Array.from({length:p.stacks},()=>p.outgoingDownPerStack)].slice(0,p.maxStacks),s=add(a,t,'cold',p,p.turns,[layers.reduce((x,y)=>x+y,0)],{stacks:layers.length,stronger:false});if(!s)return;s.localCold=layers;if(layers.length<p.maxStacks)return;H.removeState(t,s.id,'detonate');native(a,t,1612,p.stacks===2?1885:1789,p.freezeTurns,true,true);const L=a.getSkillLv(1003),n=Math.floor((700+.2*L)*(1+.01*L)*p.freezeBasePercent/100);if(n>0&&!t.isDead){a.dealDamage(n,t,0);a.battleSystem.addDotInfo({target:t,dmg:-n});}}
 function youlin(a,t,skillID){const p=param(a,'jinjiao4');if(!p||!state(a,'youlin')||a.isDead||t.isDead)return;const count=H.rand(a)*100<100-p.extraPoisonTwoStackChance?p.extraPoisonMinStacks:p.extraPoisonMaxStacks;const s=SF.createStatusEffect(1026,a,t,skillID);s.numOverlap=count;t.addStatusAtOnce(s);}
 function jianxi(a,t,p,skillID){const layers=[...(state(t,'jianxi')?.localLayers||[]),p.vulnerabilityPerStack].sort((x,y)=>y-x).slice(0,p.maxStacks),sum=layers.reduce((x,y)=>x+y,0),s=add(a,t,'jianxi',p,p.turns,[-sum/layers.length],{stacks:layers.length,power:sum,stronger:false});if(s){s.localLayers=layers;if(layers.length===p.maxStacks)H.penetrate(a,t,p.penetrateTurns,skillID);}return s;}
 // Snapshot only native counter-skill availability. Calling testShiPo here
 // would consume a random draw and confuse a failed roll with a cooldown.
 function observeDefense(c,t){if(!enabled()||!active(c)||c.actor===t||!t||t.isDead||c.skill?.feat?.get('NoHurt')||c.actor.battleSystem?.groupContext&&c.actor.team===t.team)return;const p=param(t,'jiujian4');if(!p)return;const pending=c.action.finalDefense||(c.action.finalDefense=new Map());if(pending.has(t))return;const excluded=c.actor.isBareFist()?1148:1146,ready=cf.getItem(1099,'skill').BigSkill.some(id=>id!==excluded&&t.getSkillCDLeft(id)===0);pending.set(t,{ready,shipo:false});}
 function syncStatic(a){const b=bag(a);for(const [attr,bonus]of staticBonuses.get(a)||[])attr.removeRawBonus(bonus);const bonuses=[];staticBonuses.set(a,bonuses);const put=(attr,n)=>{if(n){const x=new Raw(n);attr.addRawBonus(x);bonuses.push([attr,x]);}};
  const j=param(a,'jiujian5'),wine=param(a,'tangshi2');let sword=0;if(j&&a.neigongSkillID&&a.getSkillLv(a.neigongSkillID)>0){const L=Math.min(999,a.getSkillLv(a.neigongSkillID)),table=cf.getTable('skill_level'),k=Math.max(...Object.keys(table).map(Number).filter(n=>n<=L));sword+=(Number(table[k]?.[2576])||0)*j.coefficientCurveWeight/100/Number(cf.getConst(59));}
  if(wine&&innerMatch(a,1120)){sword+=wine.swordCoefficient;put(a.finalDmgRd,wine.meridianReduction);}
  // Native weapon coefficients share skillID2DmgMultiplier only after constant59.
  b.sword=sword;
 }
 H.wrap(SF,'createStatusEffect',function(original,args){const s=original.apply(this,args);if(!enabled())return s;const key=Object.keys(ids).find(k=>ids[k]===s.id);
  if(key&&!['jianxi','lichou'].includes(key)){s.apply=function(){disposeBonuses(this);const a=this.target,n=this.dataN;
    if(key==='chanfeng')applyBonus(this,a.penetration,-n[0]);
    if(key==='fulin'){applyBonus(this,a.shenfa,-n[0],true);applyBonus(this,a.nerfResistCh,-n[1]);applyBonus(this,a.poisonResistence,-n[2]);}
    if(key==='armor')applyBonus(this,a.defense,-n[0],true);
    if(['zhewan','cold'].includes(key))applyBonus(this,a.finalAtkBonus,-n[0]);
    if(['guard','allyGuard'].includes(key))applyBonus(this,a.fdmgBonus,n[0]);
    if(key==='muxuan')applyBonus(this,a.hitChance,-n[0]);
    if(key==='chuanzhen'){applyBonus(this,a.penetration,n[0]*this.numOverlap);applyBonus(this,a.fdmgBonus,n[1]*this.numOverlap);}
    if(key==='humai')this.localShield=Math.floor(a.hp.finalValue*n[0]/100);
   };s.dispose=function(){disposeBonuses(this);};
  }
  const lian=param(s.caster,'tjSword3');if(lian&&[1007,1008].includes(s.id)&&s.pSkillID===1040)s._dn=[s.id===1007?lian.parry:lian.counter];
  const scoped=D.spec.sourceScopedStates.find(rule=>rule.statusID===s.id&&rule.skills.includes(Number(s.pSkillID))&&param(s.caster,rule.group));
  if(scoped){s.cantBeDispersed=true;s.localFinalDescriptionSuffix=scoped.descriptionSuffix;}
  const z=param(s.caster,'zhemei1');if(z&&s.id>=1626&&s.id<=1630)s._dn=[z.parry];
  const night=param(s.caster,'tangshi4');if(night&&innerMatch(s.caster,1120)&&[1053,2184,2185,2186,2187,2188,2203].includes(s.id)&&[1142,1096].includes(s.pSkillID))s.cantBeResist=true;
  if(s.id===ids.lichou)s.cantBeResist=innerMatch(s.caster,1120);
  const hard=param(s.caster,'tangshi5');if(hard&&[1096,1956].includes(s.pSkillID)&&[2190,2195].includes(s.id)){const apply=s.apply,dispose=s.dispose;s.localFinalHard=hard;
   s.apply=function(){apply.call(this);if(this.id===2190){if(!H.getState(this.target,2195))applyBonus(this,this.target.finalAtkBonus,-hard.outgoingDown);}else{const basic=H.getState(this.target,2190);if(basic?.localFinalHard)disposeBonuses(basic);applyBonus(this,this.target.finalAtkBonus,20-hard.outgoingDown);const probe=SF.createStatusEffect(2018,this.caster,this.target,1956);if(!this.target.immuneSE(probe,{}))applyBonus(this,this.target.defense,-hard.harderDefenseDown,true);probe.disposeSideEffects();}};s.dispose=function(){try{return dispose.call(this);}finally{disposeBonuses(this);}};
  }
  const qi=param(s.caster,'qishang4');if(qi&&s.id===1067&&s.pSkillID===1131){const apply=s.apply,dispose=s.dispose;s.apply=function(){apply.call(this);applyBonus(this,this.target.finalAtkBonus,-qi.outgoingDown);};s.dispose=function(){try{return dispose.call(this);}finally{disposeBonuses(this);}};}
  return s;
 });
 H.wrap(E,'immuneSE',function(original,args){if(enabled()&&cf.getItem(args[0].id,'buff')?.localUnconditional)return false;return original.apply(this,args);});
 H.wrap(E,'applyDamage',function(original,args){const s=enabled()&&state(this,'humai');if(s?.localShield>0&&args[0]>0){const blocked=Math.min(s.localShield,args[0]);s.localShield-=blocked;args[0]-=blocked;if(s.localShield<=0)H.removeState(this,s.id,'absorbed');}return original.apply(this,args);});
 H.wrap(req('Feat').prototype,'get',function(original,args){const value=original.apply(this,args),ds=this.dataSkill,a=ds?.owner,key=args[0];if(!a||!enabled()||!family(a,ds.id)||!tier(a))return value;
  const plan=D.spec.growth.find(p=>p.id===a.attackSkillEquipped)?.stages[tier(a)];
  if(ds.id===a.attackSkillEquipped&&key==='DamegePercent'&&plan?.normalDamageScale)return this._featCfg[key]*plan.normalDamageScale;
  const patch=plan?.skills?.[ds.id];if(patch&&Object.hasOwn(patch,key))return patch[key];
  const t=param(a,'tjSword5');if(t&&[1001,1039,1041].includes(ds.id)&&key==='Attribute1AddDamege')return [6,t.mpTerm];if(t&&[1001,1039,1041].includes(ds.id)&&key==='Attribute2AddDamege')return [1,t.strengthTerm];
  if(ds.id===1131&&key==='InjuryProbability')return value+(param(a,'qishang4')?.injuryChance||0);
  if(ds.id===1228&&/^Buff[1-5]Probability$/.test(key)){const slot=key[4];if(original.call(this,'Buff'+slot+'ID')?.includes(1026))return Math.min(100,value+(param(a,'jinjiao2')?.poisonChance||0));}
  if(ds.id>=1941&&ds.id<=1945&&key==='Buff1ID'&&param(a,'tangshi3'))return [];
  if(ds.id===1142&&key==='NoHurt'&&param(a,'tangshi4'))return 0;
  if(ds.id===1789&&param(a,'zhemei5')&&key==='Buff1ID')return [];
  if(ds.id===1791&&param(a,'qishang5')&&key==='Buff1ID')return [];
  if(ds.id===1042&&param(a,'zhemei2')&&key==='Buff1Probability')return param(a,'zhemei2').fallChance;
  return value;
 });
 const skillGroup=id=>({1042:'zhemei2',1885:'zhemei4',1789:'zhemei5',1131:'qishang4',1791:'qishang5',1241:'jinjiao3',1242:'jinjiao5',1142:'tangshi4',1956:'tangshi5',1799:'xiuju4',1326:'xiuju5'}[id]||(id>=1941&&id<=1945?'tangshi3':null));
 H.wrap(DS,'get',function(original,args){const v=original.apply(this,args),key=args[0],p=param(this.owner,skillGroup(this.id));if(p&&key==='Cost'&&p.cost!==undefined)return p.cost;if(p&&key==='CD')return this.id===1131?3:p.cd??(this.id>=1941&&this.id<=1945?4:v);return v;});
 H.wrap(DS,'dmgAlgorithm',function(original,args){const a=this.owner,t=args[0],c=H.current(a);if(!enabled())return original.apply(this,args);clean(t);syncStatic(a);let ignore=0,r2=0;const r=c&&rec(c,t),p=param(a,skillGroup(this.id));
  if(family(a,this.id)){if(p&&[1242,1142,1789].includes(this.id))ignore+=p.ignore||0;if(this.id===1242&&p&&(r?.fulin??!!state(t,'fulin')))ignore+=p.boundIgnore;
  if(this.id===1789&&p)ignore+=(r?.cold??state(t,'cold')?.numOverlap??0)*p.ignorePerStack;const q=param(a,'qishang2');if(q&&active(c)&&[1088,1131].includes(this.id))ignore+=t.hp.limit<t.hp.finalValue?q.injuredIgnore:q.ignore;if(active(c)&&forms.includes(this.id))ignore+=param(a,'jiujian3')?.ignore||0;}
  const lian=param(t,'tjSword3');if(lian&&H.getState(t,1007))r2+=lian.reduction;
  if(a!==t&&active(c)){if(state(t,'jianxin'))r2+=param(t,'jiujian5')?.reduction||0;if(state(t,'guard'))r2+=param(t,'tangshi3')?.reduction||0;}
  return temporary(t.defense,-ignore,()=>temporary(t.finalDmgRd2,r2,()=>original.apply(this,args)),true);
 });
 H.wrap(Skill,'specialShipoCheck',function(original,args){const a=this._performer,c=H.current(a);if(enabled()&&active(c)&&forms.includes(this._skillID)&&state(a,'jianxin')&&param(a,'jiujian5')&&this._rival.specialShipoParentSkillId===2083)return false;return original.apply(this,args);});
 H.wrap(Skill,'testParry',function(original,args){const result=original.apply(this,args),c=H.current(this._performer),t=this._rival;if(result&&enabled()&&c&&(active(c)||c.kind==='append'&&c.action?.kind==='active')&&param(t,'tjSword5')){c.action.finalParried||=new Set();if(!c.action.finalParried.has(t)){c.action.finalParried.add(t);ring(t);}}return result;});
 // These native spells fan out from a mother skill but keep only one callback
 // field. Preserve a callback per affected DataSkill for reversible equipment.
 H.wrap(req('SpellGroup').prototype,'addSpell',function(original,args){if(enabled()&&D.families[this.parentSkill?.id]){const old=this.spells.get(args[0]);if(old){old.dispose();this.spells.delete(args[0]);}}return original.apply(this,args);});
 for(const name of ['Spell27','Spell32','Spell66','Spell67','HitEfSpell','CastEfSpell']){const proto=req(name).prototype,callbacks=new WeakMap();
  H.wrap(proto,'applyToSkill',function(original,args){const ds=args[0];if(!enabled()||!D.families[this.parentSkill?.id])return original.apply(this,args);let map=callbacks.get(this);if(!map)callbacks.set(this,map=new Map());const array=['Spell27','Spell32'].includes(name)?ds.dmgEnhancements:name==='CastEfSpell'?ds.onSkillCasts:ds.onSkillHits,previous=map.get(ds);if(previous){const i=array.indexOf(previous);if(i>=0)array.splice(i,1);}const result=original.apply(this,args);let cb=this.callback;
   if(name==='Spell66'){const native=cb,spell=this;cb=function(target){const c=H.current(spell.owner);if(!active(c))return;const r=rec(c,target);r.needleSpells||=new Set();if(r.needleSpells.has(spell.id))return;r.needleSpells.add(spell.id);if(param(spell.owner,'xiuju3')&&ds.id===spell.get('parameterN')[0]){const s=SF.createStatusEffect(2831,spell.owner,target,ds.id);s.numOverlap=ds.id===1326?(innerMatch(spell.owner,1118)?3:2):1;return target.addStatusAtOnce(s);}return native(target);};}
   if(name==='Spell67'&&this.get('parameterM')[0]===2831){
    const native=cb;
    cb=target=>H.overlordBlade?.withTrueDamage
     ? H.overlordBlade.withTrueDamage(this.owner,target,()=>native(target)) : native(target);
   }
   if(cb!==this.callback){
    const i=array.indexOf(this.callback);
    if(i>=0)array[i]=cb;
    this.callback=cb;
   }
   map.set(ds,cb);return result;});
  H.wrap(proto,'disposeForSkill',function(original,args){const ds=args[0],map=callbacks.get(this);if(!map?.has(ds))return original.apply(this,args);const saved=this.callback;this.callback=map.get(ds);try{return original.apply(this,args);}finally{map.delete(ds);this.callback=saved;}});
 }
 // Sanhuan calls the normal calculation once for each sword. Count released
 // segments (including misses), never target callbacks, counters or replicas.
 H.wrap(Skill,'calculateAtk',function(original,args){
  const cast=H.current(this._performer),p=param(this._performer,'tjSword4');
  if(!p||cast?.skill!==this||cast.skillID!==1041)return original.apply(this,args);
  const index=cast.finalSwordIndex||0,progress=bag(cast.actor),start=this.btInfo.hits.length;
  cast.finalSwordIndex=index;
  cast.finalSwordSnapshot||=[];
  cast.finalSwordSnapshot[index]=cast.kind==='replica'
   ? cast.finalParent?.finalSwordSnapshot[index]??0 : progress.swordK||0;
  const result=original.apply(this,args);
  if(active(cast)&&this.btInfo.hits.length>start){
   const missed=this.btInfo.hits.slice(start).some(hit=>hit.dodged);
   progress.swords=(progress.swords||0)+1;
   progress.missedSwords=(progress.missedSwords||0)+(missed?1:0);
   progress.swordK=(progress.swordK||0)+p.damagePerSword+(missed?p.damagePerMiss:0);
   if(missed&&p.cooldownPerMiss){
    cast.action.finalSwordCooldown=(cast.action.finalSwordCooldown||0)+p.cooldownPerMiss;
   }
  }
  cast.finalSwordIndex=index+1;
  return result;
 });
 H.wrap(req('SanhuanTaoyueSkill').prototype,'comboCalculateAtk',function(original,args){if(!enabled()||this._skillID!==1041)return original.apply(this,args);const attr=this._performer.hitChance,add=attr.addFinalBonus,remove=attr.removeFinalBonus,pending=new Set();attr.addFinalBonus=function(b){pending.add(b);return add.call(this,b);};attr.removeFinalBonus=function(b){pending.delete(b);return remove.call(this,b);};try{return original.apply(this,args);}finally{attr.addFinalBonus=add;attr.removeFinalBonus=remove;for(const b of pending)remove.call(attr,b);}});
 H.wrap(req('BattleSystem').prototype,'turnStart',function(original,args){const a=this.attacker,c=a&&bag(a).pendingReplica;if(c){delete bag(a).pendingReplica;if(!a.isDead&&!c.primary.isDead&&!this.over){const sk=req('SkillFactory').getSkill(c.skillID);sk.useMp=0;sk.itemID=0;bag(a).replicaParent=c;try{H.withKind('replica',()=>{if(sk.runTurn(a,c.primary,c.skillID,true))this.actions.push({type:1,bID:a.battleID,hID:c.primary.battleID,skid:c.skillID,itemid:0,shipo:false,r:this.turn,btInfo:sk.btInfo,localReplica:true,localParentAction:c.action.id});});}finally{delete bag(a).replicaParent;}}}return original.apply(this,args);});
 for(const method of ['setEquippedSkill','restEnableskillGrasp','setSkill'])H.wrap(E,method,function(original,args){const result=original.apply(this,args);if(enabled()){clean(this);syncStatic(this);}return result;});
 H.subscribe({
  battleStart(e){if(!enabled())return;syncStatic(e.actor);solo(e.actor);let p=param(e.actor,'jiujian5');if(p)add(e.actor,e.actor,'jianxin',p,3);p=param(e.actor,'xiuju4');if(p)add(e.actor,e.actor,'chuanzhen',p,undefined,[p.penetrationPerStack,p.damagePerStack],{stacks:9});},
  cleanup(e){if(enabled())clean(e.actor,e.reason);},
  actionStart(e){if(!enabled())return;clean(e.actor);const s=state(e.actor,'wine');if(s&&s.localFiveCreationAction!==e.action.id)e.actor.recoverMp(wineRecovery(e.actor));},
  castStart(e){if(!enabled())return;const c=e.cast,a=e.actor;clean(a);syncStatic(a);if(c.kind==='replica')c.finalParent=bag(a).replicaParent;if(!active(c))return;
   if(forms.includes(c.skillID)&&param(a,'jiujian2')){const s=state(a,'fengcang');if(s){c.finalFeng=param(a,'jiujian2').nextDamage;H.removeState(a,s.id);}}
   if(c.skillID===1131&&param(a,'qishang3')){const s=state(a,'tougu');if(s){c.finalTougu={count:s.numOverlap,...param(a,'qishang3')};c.finalPaid=e.skill.mpCost||0;H.removeState(a,s.id);}}
   if(c.ultimate&&param(a,'xiuju4'))c.finalOpening=state(a,'chuanzhen');
   if([1001,1039,1041].includes(c.skillID)&&param(a,'tjSword5')&&state(a,'yuanzhuan')){c.finalReplica=true;H.removeState(a,ids.yuanzhuan);}
  },
  beforeAttack(e){observeDefense(e.cast,e.skill?._rival||e.target);if(enabled()&&active(e.cast)&&e.skillID===1885)rec(e.cast,e.skill?._rival||e.target);},
  shipoSuccess(e){const pending=e.cast?.action?.finalDefense?.get(e.defender);if(pending)pending.shipo=true;},
  targetStart(e){if(!enabled())return;observeDefense(e.cast,e.target);const r=rec(e.cast,e.target);r.cold??=state(e.target,'cold')?.numOverlap||0;r.fulin??=!!state(e.target,'fulin');},
  hit(e){if(!enabled())return;const c=e.cast,r=rec(c,e.target);if(e.skillID===1327&&param(e.actor,'xiuju3'))r.needles??=Math.min(5,H.getState(e.target,2831)?.numOverlap||0);},
  directSettled(e){if(!enabled()||e.value<=0||!family(e.actor,e.skillID)||!['active','shipo','counter','replica'].includes(e.kind)||e.feat?.get('SpecialLogic')===1)return;const m=state(e.target,'neijin')?.localMarks?.get(e.actor);if(m)m.damage+=e.value;},
  damageEnd(e){if(enabled()&&e.kind==='counter'&&family(e.actor,e.skillID)&&e.result&&landed(e.result))youlin(e.actor,e.target,e.skillID);},
  targetEnd(e){if(!enabled()||!e.completed)return;const c=e.cast,a=e.actor,t=e.target,r=rec(c,t),hit=e.hits.some(landed),p=param(a,skillGroup(e.skillID));
   if(!family(a,e.skillID)||!hit)return;
   if(param(a,'jinjiao4')&&state(a,'youlin')){
    r.poisonHits||=new Set();
    for(const h of e.hits)if(landed(h)&&!r.poisonHits.has(h)){
     r.poisonHits.add(h);youlin(a,t,e.skillID);
    }
   }
   if(!active(c)&&!(c.kind==='replica'&&e.skillID===1039))return;
   if(e.skillID===1039){const p=param(a,'tjSword2');if(p){H.penetrate(a,t,7,1039);add(a,t,'chanfeng',p,3,[p.penetrationDown],{power:p.penetrationDown});}}
   if(e.skillID===1241&&p&&!t.isDead&&!r.boundApplied){
    r.boundApplied=true;
    const probe=SF.createStatusEffect(1610,a,t,1241);
    probe.cantBeResist=true;
    const agility=t.immuneSE(probe,{})?0:p.agilityDown;
    probe.disposeSideEffects();
    const old=state(t,'fulin')?.dataN||[0,0,0];
    add(a,t,'fulin',p,p.turns,[Math.max(old[0],agility),Math.max(old[1],p.statusResistanceDown),Math.max(old[2],p.poisonResistanceDown)],{stronger:false});
   }
   if([1099,...forms].includes(e.skillID)&&param(a,'jiujian4')&&!r.jianxi){r.jianxi=true;jianxi(a,t,param(a,'jiujian4'),e.skillID);}
   if(e.skillID===1142&&p)add(a,t,'lichou',p,3,[-p.vulnerability],{skillID:1142});
   if(e.skillID===1956&&p)H.penetrate(a,t,7,1956);
   if(e.skillID===1042&&p)armor(a,t,p,p.defenseDown);
   if(e.skillID===1003&&param(a,'zhemei3')&&!r.disarm){r.disarm=true;const p=param(a,'zhemei3');if(e.hits[0]&&landed(e.hits[0])){const weapon=t.getEquipment(req('EquipmentType')?.WEAPON??0);if(!weapon)add(a,t,'zhewan',p,3,[p.outgoingDown]);else if(H.rand(a)*100<p.disarmChance&&!native(a,t,1985,1003,1))add(a,t,'zhewan',p,3,[p.outgoingDown]);}}
   if([1885,1789].includes(e.skillID)&&p&&!r.coldDone){r.coldDone=true;cold(a,t,p);}
   if(e.skillID===1791&&p)mark(a,t,p);
   if(e.skillID===1131)explode(a,t,state(t,'neijin'));
   if([1326,1327].includes(e.skillID)){const p=param(a,'xiuju1');if(p)add(a,t,'muxuan',p,3,[p.targetHitDown]);}
   if(e.skillID===1326&&p){if(p.defenseDown)armor(a,t,p,p.defenseDown);if(p.penetrateTurns)H.penetrate(a,t,p.penetrateTurns,1326);}
  },
  damage(e){if(!enabled()||!family(e.actor,e.skillID))return;const a=e.actor,c=e.cast,r=c&&rec(c,e.target),primary=e.skillID===a.attackSkillEquipped,p=param(a,skillGroup(e.skillID));let k=0;
   if(active(c)&&primary)for(const key of ['jinjiao2','tangshi1','zhemei3','qishang1','xiuju2'])k+=param(a,key)?.damage||0;
   if(p&&p.damage)k+=p.damage;if(e.skillID===1957)k+=param(a,'tangshi2')?.damage||0;
   if(e.skillID===1039)k+=param(a,'tjSword2')?.damage||0;
   if(e.skillID===1041){const p=param(a,'tjSword4');if(p)k+=p.damage+(c?.finalSwordSnapshot?.[c.finalSwordIndex||0]??bag(a).swordK??0);}
   if((primary&&active(c)||e.kind==='shipo')&&a.attackSkillEquipped===1099)k+=param(a,'jiujian2')?.damage||0;
   if(active(c)&&forms.includes(e.skillID))k+=c.finalFeng||0;
   if(e.skillID===1131&&active(c))k+=(c.finalTougu?.count||0)*(c.finalTougu?.damagePerStack||0);
   if(e.skillID===1327)k+=(r?.needles||0)*(param(a,'xiuju3')?.damagePerNeedle||0);
   if(e.skillID===1799&&solo(a))k+=param(a,'xiuju4')?.soloDamage||0;
   syncStatic(a);e.add+=k/100+(bag(a).sword||0)*Number(cf.getConst(59))/100;
  },
  hitRate(e){if(!enabled()||!family(e.actor,e.skillID))return;const a=e.actor,key={1001:'tjSword1',1228:'jinjiao1',1099:'jiujian1',1096:'tangshi1',1003:'zhemei1',1088:'qishang1',1325:'xiuju1'}[a.attackSkillEquipped];e.add+=param(a,key)?.hit||0;const p=param(a,skillGroup(e.skillID));e.add+=p?.hit||0;if(e.skillID===1039)e.add+=param(a,'tjSword2')?.hit||0;if(e.skillID===1041)e.add+=param(a,'tjSword4')?.hit||0;if(e.skillID===1131&&active(e.cast))e.add+=(e.cast.finalTougu?.count||0)*(e.cast.finalTougu?.hitPerStack||0);},
  pozhao(e){if(enabled()&&family(e.actor,e.skillID))e.add+=param(e.actor,{1001:'tjSword1',1228:'jinjiao1',1099:'jiujian1',1096:'tangshi1',1003:'zhemei1',1088:'qishang1',1325:'xiuju1'}[e.actor.attackSkillEquipped])?.break||0;},
  qualification(e){const p=param(e.actor,'jiujian1');if(p){e.hit+=p.hit;e.parry+=p.break;}},
  castEnd(e){if(!enabled()||!active(e.cast)||e.actor.isDead)return;const a=e.actor,c=e.cast;let p;
   if(c.finalReplica)bag(a).pendingReplica=c;
   if([1039,1040].includes(e.skillID))ring(a);
   if([1241,1242].includes(e.skillID)&&(p=param(a,'jinjiao4')))add(a,a,'youlin',p,p.turns);
   if(e.skillID===1885&&(p=param(a,'zhemei4')))for(const t of c.finalTargets?.keys()||[])if(!t.isDead&&t.hp.remaining>0&&(!c.finalLockedTargets||c.finalLockedTargets.includes(t))&&(!a.battleSystem.groupContext||allOpponents(a).includes(t)))H.penetrate(a,t,p.penetrateTurns,1885);
   if(e.skillID===1099&&(p=param(a,'jiujian2')))add(a,a,'fengcang',p,3);
   if(forms.includes(e.skillID)&&(p=param(a,'jiujian5')))add(a,a,'jianxin',p,3);
   if(e.skillID===1957&&(p=param(a,'tangshi2')))add(a,a,'wine',p,3);
   if(e.skillID>=1941&&e.skillID<=1945&&(p=param(a,'tangshi3'))){add(a,a,'guard',p,4,[p.damage]);if(innerMatch(a,1120))for(const t of allies(a))add(a,t,'allyGuard',p,4,[p.teamDamage]);}
   if(e.skillID===1088&&(p=param(a,'qishang3')))add(a,a,'tougu',p,4,[],{stacks:Math.min(3,(state(a,'tougu')?.numOverlap||0)+1)});
   if(e.skillID===1131){if(p=param(a,'qishang4'))add(a,a,'humai',p,2,[p.shieldPercent]);if(c.finalTougu?.count===3){const base=c.finalPaid*c.finalTougu.refund/100;if(!a.hasEffectType(238)&&!a.consumeMpSate)a.mp.remaining=Math.min(a.mp.finalValue,a.mp.remaining+Math.floor(base*(1-Math.min(100,Math.max(0,a.mpHealResist.finalValue))/100)));}}
   const s=c.finalOpening;if(s&&state(a,'chuanzhen')===s){const p=param(a,'xiuju4'),left=s.numOverlap-1;H.removeState(a,s.id);if(left>0&&p)add(a,a,'chuanzhen',p,undefined,[p.penetrationPerStack,p.damagePerStack],{stacks:left});}
  },
  actionEnd(e){if(!enabled())return;const a=e.actor,lian=H.getState(a,1007);
   let cooldown=e.action.finalSwordCooldown||0;
   if(lian?.localFinalLian&&lian.localFiveCreationAction!==e.action.id)cooldown+=param(a,'tjSword3')?.cdReduction||0;
   // Native statusTakeEffect commits the queued cooldown before actionEnd.
   if(cooldown&&a.getSkillCDLeft(1041)>0)a.updateCD(1041,cooldown);
   const s=state(a,'neijin');for(const [caster,m]of [...(s?.localMarks||[])])if(m.until<=H.state(a).turn+1)explode(caster,a,s);
   for(const [defender,entry]of e.action.finalDefense||[]){const p=param(defender,'jiujian4');if(entry.ready&&!entry.shipo&&p&&!a.isDead&&!defender.isDead&&a.hp.remaining>0&&defender.hp.remaining>0)jianxi(defender,a,p,1099);}delete e.action.finalDefense;
  },
  stateAdded(e){if(!enabled())return;if([1007,1008].includes(e.buffID)&&e.state.pSkillID===1040&&param(e.caster,'tjSword3')){e.state.localFinalLian=true;H.retimeState(e.target,e.state,3);}},
  stateRemoved(e){if(enabled()&&e.buffID===2195){const s=H.getState(e.target,2190);if(s?.localFinalHard&&!s.localFinalBonuses?.length)applyBonus(s,e.target.finalAtkBonus,-s.localFinalHard.outgoingDown);}},
 });
 for(const recorder of [req('BattleInfoRecorder'),req('BtInfoRecorder').BtInfoRecorder])H.wrap(recorder,'findBuffs',function(original,args){const result=original.apply(this,args);if(enabled())D.projectStates(args[0],args[1],args[2],bag(args[2]));return result;});
 function allOpponents(a){return Array.from(a.battleSystem.getOppGrp(a.battleID)||[]);}
 function targetPlan(a,id,pool,primary){const c=H.current(a),spec=D.spec.multiplayer.find(s=>s.school===a.attackSkillEquipped&&s.skills.includes(Number(id)));if(!enabled()||!tier(a)||!active(c)||!spec)return null;
  if(spec.noDirectDamage)return null;let formation=spec.formation||1;if(id===1142)formation=param(a,'tangshi4')&&innerMatch(a,1120)?2:1;
  const living=pool.filter(n=>!n.entity.isDead&&n.entity.hp.remaining>0);let selected=formation===2?living.filter(n=>n.x===primary.x):formation===3?living.filter(n=>n.y===primary.y):[5,10].includes(formation)?living:living.filter(n=>n===primary);
  if(formation===10)selected=[primary,...selected.filter(n=>n!==primary).sort((a,b)=>a.x-b.x||a.y-b.y||String(a.key).localeCompare(String(b.key),'en',{numeric:true}))].slice(0,spec.cap);
  c.finalLockedTargets=selected.map(n=>n.entity);c.finalPopulation=selected.length;c.finalAreaMultiplier=selected.length<=1?1:selected.length===2?.9:.8;return {formation,entries:selected,factor:c.finalAreaMultiplier};
 }
 H.subscribe({directDamage(e){
  if(!enabled()||e.actor===e.target||e.feat?.get('SpecialLogic')===1)return;
  if(e.cast?.finalPopulation&&active(e.cast))e.multiplier*=e.cast.finalAreaMultiplier;
  if(e.skillID===1041&&e.cast?.skillID===1041&&['active','replica'].includes(e.kind)){
   const multipliers=param(e.actor,'tjSword4')?.swordMultipliers;
   e.multiplier*=multipliers?.[e.cast.finalSwordIndex]??1;
  }
 }});
 H.finalGrasp={param,state,add,rec,landed,bag,solo,ring,cold,mark,explode,syncStatic,clean,targetPlan,observeDefense};return H.finalGrasp;
});
