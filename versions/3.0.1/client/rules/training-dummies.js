// Private, reward-free trials. The original 2038 NPC is only a model template.
(function (root) {
  'use strict';
  const soloID = 90004000, groupID = 90004001;
  const health = Object.freeze([500000, 1000000, 2500000]);
  const elite = Object.freeze({id:groupID, alone:1, roll:0});
  const defaultHP = health[1], groupHP = health.at(-1);

  function npc(template, id, hp = defaultHP) {
    if (!template || ![soloID,groupID].includes(id) || !health.includes(hp))
      throw Error('木桩参数无效');
    const group = id === groupID;
    return {
      ...JSON.parse(JSON.stringify(template)), NpcID:id,
      NpcName:group ? 'localGroupTrainingDummy' : 'localTrainingDummy',
      Type:1, Camp:0, HP:group ? groupHP : hp, MP:0, Attack:0, Hit:0, Miss:0, Defense:0,
      exp:0, bili:0, shenfa:0, gengu:0, wuxing:0, BreakDef:0, InterDamRes:0,
      AttributeType:0, Weapon:0, Equip:[], AI:[], HardModel:[0,0], jineng:[1,1],
      qinggong:[7,1], neigong:[8,1], fistSkill:[1,1], skillID2Level:{1:1,7:1,8:1},
      excess:'0', fightarray:group ? [1028] : [], exchange_npc:[], meridians:[], Drop:0, FightScene:0,
    };
  }
  function install(req) {
    const utils = req('MadUtils'), init = utils.initRivalEntity;
    utils.initRivalEntity = function (entity, data, ...args) {
      const result = init.call(this, entity, data, ...args);
      if (data.NpcID !== soloID && data.NpcID !== groupID) return result;
      entity.localDummy = true;
      for (const name of ['hp','mp','attack','defense','hitChance','dodge','strength','shenfa','gengu','perception']) {
        const value = name === 'hp' ? data.HP : 0;
        Object.defineProperty(entity[name], 'finalValue', {configurable:true, get:() => value});
      }
      entity.hp.init();
      entity.mp.init();
      entity.initialHp = entity.initialHpLimit = data.HP;
      return result;
    };
    const damage = req('DataSkill').prototype, calculate = damage.dmgAlgorithm;
    damage.dmgAlgorithm = function (...args) {
      return this.owner.localDummy ? 0 : calculate.apply(this, args);
    };
  }

  const rules = Object.freeze({closeMethod:'localTrainingClose', soloID, groupID, health, defaultHP, groupHP, elite, npc, install});
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleTrainingDummies = rules;
})(globalThis);
