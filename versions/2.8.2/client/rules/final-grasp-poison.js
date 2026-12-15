(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installFinalGraspPoison=factory;})(function install(req,D){
 'use strict';
 const cf=req('CFMgr'),H=cf.localFiveSchoolCombat,F=H.finalGrasp,E=req('BattleEntity').prototype;
 if(F.poison)return;const enabled=()=>cf.dic.localFinalGraspVersion===D.VERSION;
 const pool=D.spec.poisonPool;
 const protectedLayer=layer=>layer.localPoisonUndispellable===true;
 function sample(s){const c=Object.create(Object.getPrototypeOf(s),Object.getOwnPropertyDescriptors(s));c._dn=Array.isArray(s._dn)?s._dn.slice():s._dn;c._dm=Array.isArray(s._dm)?s._dm.slice():s._dm;c._modifiedDn=null;c._modifiedDm=null;c.sideEffects=[];c.overlapJudge=null;c.numOverlap=1;for(const key of ['prev','next','nextNode','previous','_next','_prev'])if(Object.hasOwn(c,key))c[key]=null;return c;}
 function layers(s){return s?.localPoisonLayers||Array.from({length:s?.numOverlap||0},()=>sample(s));}
 const functionIDs=new WeakMap();let nextFunctionID=0;
 function batches(entries){const map=new Map();for(const l of entries){if(l.healFun&&!functionIDs.has(l.healFun))functionIDs.set(l.healFun,++nextFunctionID);const key=JSON.stringify([l.caster.battleID,l.pSkillID,l.round,l._numRounds,l.pending,l._dn,l._dm,l.drainCoe,l.dmgMultiplier,l.overlapBonus,l.nBonus,l.nPlus,l.mBonus,l.mPlus,l._lv,l.interval,l.countMode,l.healFun?functionIDs.get(l.healFun):null]);if(!map.has(key))map.set(key,[]);map.get(key).push(l);}return [...map.values()].map(members=>{const value=sample(members[0]);value.maxNumOverlap=Math.max(value.maxNumOverlap,members.length);value.numOverlap=members.length;return {members,value};});}
 function bind(s,entries){s.localPoisonLayers=entries;s.maxNumOverlap=Math.max(s.maxNumOverlap,entries.length);s.numOverlap=entries.length;const nativeTick=s.takeEffect,nativeDrain=s.drain,nativeUpdate=s.updateRounds;
  Object.defineProperty(s,'dispersable',{configurable:true,get(){return !this._cantBeDispersed&&this.localPoisonLayers.some(l=>!protectedLayer(l));}});
  Object.defineProperty(s,'unDebreak',{configurable:true,get(){return !this._unDebreak&&this.localPoisonLayers.some(l=>!protectedLayer(l));},set(v){this._unDebreak=v;}});
  Object.defineProperty(s,'roundLeft',{configurable:true,get(){
   const entries=this.localPoisonLayers;
   return Math.max(entries.filter(l=>l.countMode===1).length,...entries.filter(l=>l.countMode!==1).map(l=>l.numRounds-l.round));
  }});
  s.takeEffect=function(){for(const {value}of batches(this.localPoisonLayers)){if(this.target.isDead)break;nativeTick.call(value);}};
  s.updateRounds=function(){
   const entries=this.localPoisonLayers;
   // Native DecSpell13 spends one stack across the target's counted poison.
   // Timed poison and protected Youlin slots keep their own expiry.
   const spent=entries.find(l=>l.countMode===1&&!l.pending&&!l.permanent);
   for(const {value,members}of batches(entries)){
    nativeUpdate.call(value);
    if(H.getState(this.target,pool.statusID)!==this)return;
    for(const l of members){
     l.round=value.round;l.pending=value.pending;
     l._markfordeletion=l.countMode===1?l===spent:value.markfordeletion();
    }
   }
   this.localPoisonLayers=entries.filter(l=>!l.markfordeletion());
   this.numOverlap=this.localPoisonLayers.length;
   this.target._sID2NLayersDic[pool.statusID]=this.numOverlap;
   if(!this.numOverlap)this.setMarkForDeletion();
  };
  s.drain=function(){let total=0;for(const {value}of batches(this.localPoisonLayers))total+=nativeDrain.call(value);this.localPoisonLayers=[];this.setMarkForDeletion();return total;};
 }
 // Extra slots retain their original caster and clock on an ordinary refresh,
 // even if some of the first five slots have since been dispelled.
 function nextLayers(old,incoming){
  const ordinary=[],extra=[];
  for(const l of layers(old))(l.localExtraSlot?extra:ordinary).push(l);
  const mantra=F.param(incoming.caster,'jinjiao4');
  const extended=!!mantra&&!!F.state(incoming.caster,'youlin');
  const counted=incoming.countMode===1;
  const limit=counted?incoming.maxNumOverlap:extended?mantra.poisonMaxStacks:pool.baseMaxStacks;
  const baseLimit=Math.min(limit,pool.baseMaxStacks),extraLimit=limit-baseLimit;
  if(counted){
   ordinary.splice(0,Math.max(0,ordinary.length-baseLimit));
   // A lower-grade counted application cannot renew high-grade counted slots.
   for(let i=0;extra.length>extraLimit&&i<extra.length;){
    if(extra[i].countMode===1)extra.splice(i,1);else i++;
   }
  }
  function refreshed(layer,extraSlot){
   if(layer.countMode===1||counted){const copy=sample(layer);copy.localExtraSlot=extraSlot;return copy;}
   const copy=sample(layer),duration=extended?pool.targetTurns:incoming.numRounds;
   Object.defineProperty(copy,'numRounds',{configurable:true,writable:true,value:duration});
   copy._numRounds=duration;copy.round=incoming.round;copy.pending=incoming.pending;
   copy._markfordeletion=false;copy.localExtraSlot=extraSlot;
   return copy;
  }
  for(const entry of layers(incoming)){
   const layer=sample(entry);
   layer.localPoisonUndispellable=!!mantra?.poisonUndispellable;
   layer.localPoisonDispelResistance=mantra?.poisonDispelResistance||0;
   if(extraLimit&&ordinary.length>=baseLimit){
    extra.push(layer);
    if(extra.length>extraLimit)extra.shift();
   }else{
    ordinary.push(layer);
    if(ordinary.length>baseLimit)ordinary.shift();
   }
  }
  return ordinary.map(l=>refreshed(l,false)).concat(extra.map(l=>extraLimit?refreshed(l,true):sample(l)));
 }
 H.wrap(E,'addStatusAtOnce',function(original,args){
  const s=args[0];
  if(!enabled()||s.id!==pool.statusID)return original.apply(this,args);
  const old=H.getState(this,pool.statusID);
  // Prepare copies before the native immunity check, leaving the live pool intact on rejection.
  bind(s,nextLayers(old,s));const temporary=Object.getOwnPropertyDescriptor(s,'isTemporary');Object.defineProperty(s,'isTemporary',{configurable:true,value:false});if(old)old.localPoisonReplacing=true;
  try{return original.apply(this,args);}finally{if(temporary)Object.defineProperty(s,'isTemporary',temporary);else delete s.isTemporary;if(old)delete old.localPoisonReplacing;}
 });
 H.wrap(E,'removeStatusEffect',function(original,args){
  const s=args[0];
  if(!enabled()||s.id!==pool.statusID||!s.localPoisonLayers||s.localPoisonReplacing||
     (s.localFiveRemoval&&!['dispel','cleanse'].includes(s.localFiveRemoval))||
     s.markfordeletion()||this.isDead||H.state(this).endingBattle)return original.apply(this,args);
  // Native dispel addresses the whole poison once. Keep each source's eligible
  // layers together, without consuming a random draw when reading its tooltip.
  const rolls=new Map();
  const keep=s.localPoisonLayers.filter(layer=>{
   if(protectedLayer(layer))return true;
   const chance=layer.localPoisonDispelResistance;
   if(!chance)return false;
   if(!rolls.has(layer.caster))rolls.set(layer.caster,H.rand(this)*100);
   return rolls.get(layer.caster)<chance;
  });
  if(!keep.length)return original.apply(this,args);
  s.localPoisonLayers=keep;
  s.numOverlap=keep.length;
  this._sID2NLayersDic[pool.statusID]=keep.length;
 });
 function bonusDamage(actor,target,p){
  const poison=H.getState(target,pool.statusID);
  if(!poison||target.isDead||target.hp.remaining<=0)return 0;
  const battle=actor.battleSystem;
  if(battle.groupContext){
   const opponents=actor.team===1?battle.sqGroupB:battle.sqGroupA;
   if(!(opponents?.getAllActiveFighters?.()||battle.getOppGrp(actor.battleID)).includes(target))return 0;
  }
  const received=target.getStateByEffectType(254);
  const entries=layers(poison);
  const tickDamage=value=>value.calculateDmg()*(1+value.dmgMultiplier)*
   (received?.dataN.includes(value.Effect)?1+received.dataM[0]/100:1);
  let remaining=0;
  for(const {value} of batches(entries.filter(l=>l.countMode!==1))){
   const pendingTick=value.pending&&value.checkRoundCondition()?1:0;
   const ticks=pendingTick+Math.max(0,Math.floor(value.numRounds/value.interval)-Math.floor(value.round/value.interval));
   remaining+=ticks*tickDamage(value);
  }
  const counted=entries.filter(l=>l.countMode===1);
  // Pending applications tick once before their first decrement. Use the same
  // removal order as updateRounds without advancing any live state.
  let spent=counted.findIndex(l=>!l.pending);
  while(counted.length){
   for(const {value} of batches(counted))remaining+=tickDamage(value);
   if(spent>=0)counted.splice(spent,1);
   spent=0;
  }
  const amount=Math.max(0,remaining*p.poisonBonusPercent/100);
  if(amount){actor.dealDamage(amount,target,0);actor.battleSystem.addDotInfo({target,dmg:-amount});}
  return amount;
 }
 // The school hit handler appends any legal Youlin layers before this subscriber runs.
 H.subscribe({targetEnd(e){
  if(!e.completed||!e.cast.active||e.skillID!==1242||e.actor.isDead)return;
  const p=F.param(e.actor,'jinjiao5');
  if(!p||!e.hits.some(F.landed))return;
  const r=F.rec(e.cast,e.target);
  if(!r.poisonBonusApplied){r.poisonBonusApplied=true;bonusDamage(e.actor,e.target,p);}
 }});
 F.poison={bonusDamage,layers,protectedLayer};
});
