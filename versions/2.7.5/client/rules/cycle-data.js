(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MapleCycleData=api;})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // The 100-point base belongs only to the first life. Attribute conversion,
  // age and native bonuses remain in the original HungerAttr calculation.
  const rounds=cycle=>Math.max(0,Math.floor(Number(cycle?.[0])||0));
  const hungerBase=cycle=>rounds(cycle)===0?100:0;
  function npcSkillLevel(baseLevel,cycle,increase,cap){
    return Math.min(cap,Number(baseLevel)+rounds(cycle)*increase);
  }
  const basicSkillAttribute=level=>Math.floor(level/10);
  function migrate(role){if(role.isRogueRole)return false;const value=hungerBase(role.marryObj?.cycleObj);if(role.baseValueAy[24]===value)return false;role.baseValueAy[24]=value;return true;}
  return Object.freeze({rounds,hungerBase,npcSkillLevel,basicSkillAttribute,migrate});
});
