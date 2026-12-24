(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else LocalGame.installCombatRules=factory;})(function(req){
 const cycleRules=typeof module==='object'&&module.exports?require('../rules/cycle-data.js'):globalThis.MapleCycleData;
 const cf=req('CFMgr');if(cf.localRules050)return;cf.localRules050=true;
 const utils=req('MadUtils'),create=utils.createPlayerBattleEntity;
 // Enhanced normal attacks consume emotion for Duanqing, MP for other schools.
 utils.isNormalEnhancementAvailable=function(actor,id){return Number(id)===1086?actor.emotion.remaining>=Number(cf.getItem(id,'skill').Cost):actor.isMpAvailable(Number(id));};
 const battle=req('BattleSystem').prototype,cast=battle.castSkill;
 battle.castSkill=function(id,skillID,itemID,useMp,...rest){const actor=this.getPlayer(String(id)),skill=actor?.getSkill(Number(skillID));if(!itemID&&useMp&&skill&&skill.get('Type1')<3&&!utils.isNormalEnhancementAvailable(actor,skillID))useMp=0;return cast.call(this,id,skillID,itemID,useMp,...rest);};
 const damage=req('DataSkill').prototype,calculate=damage.dmgAlgorithm;
 // Native 岳家枪法 effects in the TW tables postdate the Web status factory.
 // Leave creation, immunity, stacking, dispels and attached buffs to Cocos.
 const factory=req('StatusEffectFactory'),makeStatus=factory.createStatusEffect;
 const entity=req('BattleEntity').prototype,operate=entity.beforeOperate,testHit=damage.testHit;
 factory.createStatusEffect=function(...args){
  const effect=makeStatus.apply(this,args);
  // Attribute 62 is the counter chance on a hit without a parry. The old
  // engine exposes the attribute but its numbered lookup ends at 61.
  if(effect.Effect===20&&effect.dataN[0]===62){
   const target=effect.target;
   target.id2AttributeDic[62] ??= target.caWithoutParryCh;
  }
  if(effect.id===2103&&effect.Effect===127){
   // Ef127 tests exact equality. A blocked 蔽月 never creates Ef128, so
   // its dispose cannot reset the counter. Finish only that missed cycle.
   const trigger=effect.trigger;
   effect.trigger=function(...args){
    const result=trigger.apply(this,args);
    if(this.target.numHit===this.dataN[0]&&!this.target.hasEffectID(this.dataM[0])){
     this.target.numHit=0;
     this.isCombos=false;
    }
    return result;
   };
  }
  if(effect.Effect===345){
   effect.apply=function(){
    // statusTakeEffect posts the skill's effective CD before applying 5293.
    const actor=this.target,cd=actor.getSkillCDLeft(this.pSkillID);
    if(!this.dataN.includes(this.pSkillID)||cd<=0)return;
    for(const id of this.dataN){
     if(id!==this.pSkillID&&actor.getSkill(id)&&actor.getSkillCDLeft(id)<cd)actor.addToCDByAmount(id,cd);
    }
   };
  }
  return effect;
 };
 damage.testHit=function(target,...args){
  // The stance forbids dodging. Keep the separate native parry check.
  return target.hasEffectType(346)||testHit.call(this,target,...args);
 };
 entity.beforeOperate=function(...args){
  const result=operate.apply(this,args);
  // The on-hit attachment (42 -> 12) removes the stance when struck.
  // Only a stance surviving to the next action can grant 凝势.
  const stance=this.getStateByEffectType(357);
  if(stance&&!stance.markfordeletion()&&!this.isDead){
   this.removeStatusEffect(stance);
   for(const id of stance.dataN)req('BattleUtils').triggerStateAtOnce(id,stance.caster,this,stance.pSkillID,true);
  }
  return result;
 };
 damage.dmgAlgorithm=function(target,feat,...args){if(Number(feat.get('LevelupNum'))!==0)return calculate.call(this,target,feat,...args);const get=feat.get;feat.get=function(key){return key==='LevelupNum'?Infinity:get.call(this,key);};try{return calculate.call(this,target,feat,...args);}finally{feat.get=get;}};
 function hasGrowth(cycle){return Array.isArray(cycle)&&Array.isArray(cycle[7])&&cycle[7].length===4&&Array.isArray(cycle[8])&&cycle[8].length===4;}
 // Slot 8 already includes the random attributes. Rebuild from natural values
 // so snapshots containing grown values cannot apply the same growth twice.
 function applyGrowth(entity,cycle,addAtt){if(!hasGrowth(cycle))return false;entity.hunger.baseValue=cycleRules.hungerBase(cycle);for(const [i,name,base]of [[0,'strength','baseStrength'],[1,'shenfa','baseShenfa'],[2,'gengu','baseGengu'],[3,'perception','basePerception']])entity[name].baseValue=(Number(entity[base])||0)+(Number(cycle[7][i])||0)+(Number(cycle[8][i])||0)+(Number(addAtt?.[i])||0);return true;}
 utils.hasLocalCycleGrowth=hasGrowth;
 utils.applyLocalCycleGrowth=applyGrowth;
 utils.applyLocalBreakthrough=function(entity,stats){
  const RawBonus=req('RawBonus');
  if(!entity.localBreakthroughBonuses){entity.localBreakthroughBonuses={hp:new RawBonus(0),mp:new RawBonus(0)};for(const key of ['hp','mp'])entity[key].addRawBonus(entity.localBreakthroughBonuses[key]);}
  for(const key of ['hp','mp'])entity.localBreakthroughBonuses[key].baseValue=Math.max(0,Number(stats?.[key])||0);
 };
 // The native factory starts at age 13. Keep elapsed time as its age bonus.
 utils.applyRoleBase=function(entity,age,hp=entity.hp.remaining,limit=entity.hp.limit,mp=entity.mp.remaining){
  entity.age.baseValue=age??13;
  entity.curAge=entity.age.finalValue;
  entity.hp.limit=Math.min(limit,entity.hp.finalValue);
  entity.hp.remaining=Math.min(hp,entity.hp.limit);
  entity.mp.remaining=Math.min(mp,entity.mp.finalValue);
 };
 utils.createPlayerBattleEntity=function(data){
  const entity=create.apply(this,arguments);
  const vitals=[data.rogueHp??data.hpRemaining,data.rogueHpLimit??data.hpLimit,data.rogueMp??data.mpRemaining];
  applyGrowth(entity,hasGrowth(data.cycleObj)?data.cycleObj:data.marryObj?.cycleObj,data.addAtt);
  utils.applyLocalBreakthrough(entity,data.breakthroughStats);
  entity.localAdminSkills=Array.isArray(data.adminSkillIDs)?data.adminSkillIDs:[];
  entity.hunger.baseValue=data.talentMap||data.rogueHp!==undefined?data.hungerBase:cycleRules.hungerBase(data.cycleObj||data.marryObj?.cycleObj);
  entity.hunger.remaining=data.hungerRemaining;
  utils.applyRoleBase(entity,data.ageBase,...vitals);
  if(data.localCrossRobotBase){
   for(const key of ['strength','shenfa','gengu','perception','penetration','parryCh'])entity[key].baseValue=data.localCrossRobotBase[key];
   entity.hp.init();entity.mp.init();
   entity.initialHpLimit=entity.hp.limit;entity.initialHp=entity.hp.remaining;
  }
  return entity;
 };
 return applyGrowth;
});
