(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else LocalGame.installCombatRules=factory;})(function(req){
 const cycleRules=typeof module==='object'&&module.exports?require('../rules/cycle-data.js'):globalThis.MapleCycleData;
 const cf=req('CFMgr');if(cf.localRules050)return;cf.localRules050=true;
 for(const method of ['getConst','getConstByID']){const original=cf[method];cf[method]=function(id){return Number(id)===73?Number(original.call(this,74))*.8:original.apply(this,arguments);};}
 const utils=req('MadUtils'),create=utils.createPlayerBattleEntity;
 // Enhanced normal attacks consume emotion for Duanqing, MP for other schools.
 utils.isNormalEnhancementAvailable=function(actor,id){return Number(id)===1086?actor.emotion.remaining>=Number(cf.getItem(id,'skill').Cost):actor.isMpAvailable(Number(id));};
 const spells=req('SpellFactory'),createSpell=spells.createSpell;
 spells.createSpell=function(id,...args){
  if(Number(id)!==10374)return createSpell.call(this,id,...args);
  const spell=createSpell.call(this,10373,...args);spell.id=10374;
  spell.applyToSkill=function(skill){this.callback=coeff=>{coeff.multiplier+=.01*this.get('parameterM')[0];};skill.dmgEnhancements.push(this.callback);};
  return spell;
 };
 const battle=req('BattleSystem').prototype,cast=battle.castSkill;
 battle.castSkill=function(id,skillID,itemID,useMp,...rest){const actor=this.getPlayer(String(id)),skill=actor?.getSkill(Number(skillID));if(!itemID&&useMp&&skill&&skill.get('Type1')<3&&!utils.isNormalEnhancementAvailable(actor,skillID))useMp=0;return cast.call(this,id,skillID,itemID,useMp,...rest);};
 const damage=req('DataSkill').prototype,calculate=damage.dmgAlgorithm;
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
 utils.createPlayerBattleEntity=function(data){
  const entity=create.apply(this,arguments);
  const vitals=[data.rogueHp??data.hpRemaining,data.rogueHpLimit??data.hpLimit,data.rogueMp??data.mpRemaining];
  applyGrowth(entity,hasGrowth(data.cycleObj)?data.cycleObj:data.marryObj?.cycleObj,data.addAtt);
  utils.applyLocalBreakthrough(entity,data.breakthroughStats);
  entity.age.baseValue=data.ageBase??13;entity.curAge=entity.age.finalValue;
  entity.hunger.baseValue=data.talentMap||data.rogueHp!==undefined?data.hungerBase:cycleRules.hungerBase(data.cycleObj||data.marryObj?.cycleObj);
  entity.hunger.remaining=data.hungerRemaining;
  entity.hp.limit=Math.min(vitals[1],entity.hp.finalValue);entity.hp.remaining=Math.min(vitals[0],entity.hp.limit);
  entity.mp.remaining=Math.min(vitals[2],entity.mp.finalValue);
  if(data.localCrossRobotBase){
   for(const key of ['strength','shenfa','gengu','perception','penetration','parryCh'])entity[key].baseValue=data.localCrossRobotBase[key];
   entity.hp.init();entity.mp.init();
   entity.initialHpLimit=entity.hp.limit;entity.initialHp=entity.hp.remaining;
  }
  return entity;
 };
 return applyGrowth;
});
