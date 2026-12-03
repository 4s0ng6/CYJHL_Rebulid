(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installFinalGraspPoison=factory;})(function install(req,D){
 'use strict';
 const cf=req('CFMgr'),H=cf.localFiveSchoolCombat,F=H.finalGrasp,SF=req('StatusEffectFactory'),E=req('BattleEntity').prototype;
 if(F.poison)return;const enabled=()=>cf.dic.localFinalGraspVersion===D.VERSION;
 const protectedLayer=l=>!l.caster.isDead&&!!F.state(l.caster,'youlin')&&!!F.param(l.caster,'jinjiao4');
 function sample(s){const c=Object.create(Object.getPrototypeOf(s),Object.getOwnPropertyDescriptors(s));c._dn=Array.isArray(s._dn)?s._dn.slice():s._dn;c._dm=Array.isArray(s._dm)?s._dm.slice():s._dm;c._modifiedDn=null;c._modifiedDm=null;c.sideEffects=[];c.overlapJudge=null;c.numOverlap=1;for(const key of ['prev','next','nextNode','previous','_next','_prev'])if(Object.hasOwn(c,key))c[key]=null;return c;}
 function layers(s){return s?.localPoisonLayers||Array.from({length:s?.numOverlap||0},()=>sample(s));}
 const functionIDs=new WeakMap();let nextFunctionID=0;
 function batches(entries){const map=new Map();for(const l of entries){if(l.healFun&&!functionIDs.has(l.healFun))functionIDs.set(l.healFun,++nextFunctionID);const key=JSON.stringify([l.caster.battleID,l.pSkillID,l.round,l._numRounds,l.pending,l._dn,l._dm,l.drainCoe,l.dmgMultiplier,l.overlapBonus,l.nBonus,l.nPlus,l.mBonus,l.mPlus,l._lv,l.interval,l.countMode,l.healFun?functionIDs.get(l.healFun):null]);if(!map.has(key))map.set(key,[]);map.get(key).push(l);}return [...map.values()].map(members=>{const value=sample(members[0]);value.numOverlap=members.length;return {members,value};});}
 function bind(s,entries){s.localPoisonLayers=entries;s.numOverlap=entries.length;const nativeTick=s.takeEffect,nativeDrain=s.drain,nativeUpdate=s.updateRounds;
  Object.defineProperty(s,'dispersable',{configurable:true,get(){return !this._cantBeDispersed&&this.localPoisonLayers.some(l=>!protectedLayer(l));}});
  Object.defineProperty(s,'unDebreak',{configurable:true,get(){return !this._unDebreak&&this.localPoisonLayers.some(l=>!protectedLayer(l));},set(v){this._unDebreak=v;}});
  Object.defineProperty(s,'roundLeft',{configurable:true,get(){return Math.max(0,...this.localPoisonLayers.map(l=>l.numRounds-l.round));}});
  s.takeEffect=function(){for(const {value}of batches(this.localPoisonLayers)){if(this.target.isDead)break;nativeTick.call(value);}};
  s.updateRounds=function(){for(const {value,members}of batches(this.localPoisonLayers)){nativeUpdate.call(value);if(H.getState(this.target,1026)!==this)return;for(const l of members){l.round=value.round;l.pending=value.pending;l._markfordeletion=value.markfordeletion();}}this.localPoisonLayers=this.localPoisonLayers.filter(l=>!l.markfordeletion());this.numOverlap=this.localPoisonLayers.length;this.target._sID2NLayersDic[1026]=this.numOverlap;if(!this.numOverlap)this.setMarkForDeletion();};
  s.drain=function(){let total=0;for(const {value}of batches(this.localPoisonLayers))total+=nativeDrain.call(value);this.localPoisonLayers=[];this.setMarkForDeletion();return total;};
 }
 H.wrap(E,'addStatusAtOnce',function(original,args){const s=args[0],old=H.getState(this,1026);if(!enabled()||s.id!==1026||!(old?.localPoisonLayers||F.param(s.caster,'jinjiao2')||F.param(s.caster,'jinjiao4')||F.param(s.caster,'jinjiao5')))return original.apply(this,args);
  // Native 1026 refreshes the whole pool. Clone before immunity so a rejected
  // incoming poison cannot refresh the live pool or mutate its caster samples.
  const duration=s.numRounds,entries=[...layers(old),...layers(s)].slice(-5).map(l=>{const c=sample(l);Object.defineProperty(c,'numRounds',{configurable:true,writable:true,value:duration});c._numRounds=s._numRounds;c.round=s.round;c.pending=s.pending;c._markfordeletion=false;return c;});bind(s,entries);const temporary=Object.getOwnPropertyDescriptor(s,'isTemporary');Object.defineProperty(s,'isTemporary',{configurable:true,value:false});if(old)old.localPoisonReplacing=true;
  try{return original.apply(this,args);}finally{if(temporary)Object.defineProperty(s,'isTemporary',temporary);else delete s.isTemporary;if(old)delete old.localPoisonReplacing;}
 });
 H.wrap(E,'removeStatusEffect',function(original,args){const s=args[0];if(enabled()&&s.id===1026&&s.localPoisonLayers&&!s.localPoisonReplacing&&!s.localFiveRemoval&&!s.markfordeletion()&&!H.state(this).endingBattle){const keep=s.localPoisonLayers.filter(protectedLayer);if(keep.length){s.localPoisonLayers=keep;s.numOverlap=keep.length;this._sID2NLayersDic[1026]=keep.length;return;}}return original.apply(this,args);});
 function drain(a,t,p){const s=H.getState(t,1026);if(!s||t.isDead)return 0;const rows=s.localPoisonLayers||[s],saved=rows.map(l=>l.drainCoe);H.removeState(t,1026,'drain');try{rows.forEach(l=>{l.drainCoe*=p.poisonDrainPercent/100;});return s.drain();}finally{rows.forEach((l,i)=>{l.drainCoe=saved[i];});}}
 H.subscribe({targetEnd(e){const p=F.param(e.actor,'jinjiao5');if(!enabled()||!p||!e.completed||!e.cast.active||e.skillID!==1242)return;const r=F.rec(e.cast,e.target);if(r.poisonDrained)return;r.poisonDrained=true;drain(e.actor,e.target,p);}});
 F.poison={drain,layers,protectedLayer};
});
