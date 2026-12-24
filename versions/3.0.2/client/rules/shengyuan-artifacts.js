(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MapleShengyuanArtifacts = api;
})(typeof globalThis === 'object' ? globalThis : this, function() {
  'use strict';
  // Version-owned balance views and narrow native adapters. Item eligibility,
  // equipment instances and the original status lifecycle remain native.
  const VERSION = 'shengyuan-artifacts-v26';
  const poisonID = 9301001;
  const poisonDescriptionID = 9301002;
  const swordBleedDescriptionID = 9301003, swordBreakDescriptionID = 9301004;
  const blackNightDamageID = 9301005;
  const values = Object.freeze({manaReturn: 8, swordChance: 60, poisonAttack: 15, poisonFixed: 400,
    poisonTurns: 3, poisonLayers: 2, swordBleedAttack: 100, swordBleedFixed: 400, swordBreakFixed: 30,
    swordCooldown: 2, swordSealTurns: 2, blackNightPenetration: 10, blackNightDamage: 15});
  const itemIDs = Object.freeze([7761, 7762, 7763, 7764, 7765, 7766]);
  const texts = Object.freeze({
    [poisonID]: '圣渊之毒',
    2302984: '形状古怪的拳套，因材质特殊，对决中可吸人内力。',
    12794: '攻击吸取目标内力，数值为伤害的8%，受双方内力境界影响。',
    12795: '破防+10，伤害+15%。',
    12796: '攻击60%概率随机施加流血、封穴或破甲。流血每回合造成400+攻击力100%的伤害，持续3回合；封穴持续2回合，可驱散；破甲使防御降低30点，持续3回合，不可驱散、不可抵抗。任一效果触发后，共同冷却2回合。',
    12797: '攻击附加圣渊之毒，每层每回合造成400+攻击力15%的伤害，持续3回合，最多叠加2层，不可驱散。',
    12798: '鞭法伤害+15%，龙骨鞭法及绝招伤害额外+50%（可叠加）。',
    12799: '攻击附加圣渊之毒，每层每回合造成400+攻击力15%的伤害，持续3回合，最多叠加2层，不可驱散；暗器伤害+15%。',
    [poisonDescriptionID]: '每层每回合受到400+施毒者攻击力15%的伤害，持续3回合，最多叠加2层，不可驱散。',
    [swordBleedDescriptionID]: '每回合受到400+施加者攻击力100%的流血伤害，持续3回合。',
    [swordBreakDescriptionID]: '防御降低30点，持续3回合，不可驱散、不可抵抗。'
  });
  const clone = value => JSON.parse(JSON.stringify(value));
  const projectedTables = new WeakSet();
  function expect(row, expected, label) {
    if (!row || Object.entries(expected).some(([key, value]) => JSON.stringify(row[key]) !== JSON.stringify(value))) {
      throw Error('圣渊神器原配置已变更，需重新核对：' + label);
    }
  }
  function validate(base, baseTexts) {
    for (let index = 0; index < itemIDs.length; index++) {
      const itemID = itemIDs[index], skillID = 1774 + index;
      expect(base.item?.[itemID], {BuffSet: [skillID], EquipType: 1}, 'item ' + itemID);
      expect(base.skill?.[skillID], {ID1: skillID * 100 + 1, Probability1: 100, Description: 12794 + index}, 'skill ' + skillID);
    }
    const buffs = [1576, 1577, 1578, 1582, 1583, 1585];
    buffs.forEach((id, index) => expect(base.feat?.[(1774 + index) * 100 + 1], {Trigger: 1, Target: 1, Buff1ID: [id], Buff1Probability: 100}, 'equipment feat ' + id));
    expect(base.buff?.[1576], {Effect: 14, DataN: [1]}, 'mana return');
    expect(base.buff?.[1577], {Effect: 20, DataN: [22], DataM: [30], withbuff: [], SkillLevel: 0}, 'original Black Night');
    expect(base.skill?.[1033], {Passivetrigger: 1076, Type: 3, Name: 10514}, 'Jade Maiden inner art');
    expect(base.skill?.[1076], {ID1: 107601}, 'Jade Maiden passive');
    expect(base.feat?.[107601], {Trigger: 1, Target: 1, Buff1ID: [1036], Buff1Probability: 100}, 'Jade Maiden passive entry');
    expect(base.buff?.[1036], {Effect: 15, DataN: [], DataM: [], SkillLevel: 2}, 'Jade Maiden final damage pool');
    expect(base.constant?.[73], {Date: 0.8}, 'PVP penetration coefficient');
    expect(base.constant?.[74], {Date: 1}, 'PVE penetration coefficient');
    expect(base.buff?.[1578], {Effect: 87, DataN: [10], DataM: [1579, 1580, 1581]}, 'sword trigger');
    expect(base.buff?.[1579], {Effect: 1, DataN: [100], DataM: [], round: 3, diejia: 0}, 'sword bleeding');
    expect(base.buff?.[1580], {Effect: 3, round: 3, diejia: 0, IsDebreak: 1, IsResist: 0}, 'sword seal');
    expect(base.buff?.[1581], {Effect: 2, DataN: [10], DataM: [-50], round: 3, diejia: 0, IsDebreak: 1, IsResist: 0}, 'sword armor break');
    expect(base.buff?.[1582], {Effect: 45, DataN: [100], DataM: [1026]}, 'staff trigger');
    expect(base.buff?.[1585], {Effect: 45, DataN: [100], DataM: [1026], withbuff: [1586]}, 'dart trigger');
    expect(base.buff?.[1583], {Effect: 27, DataN: [8], DataM: [15], withbuff: [1584]}, 'whip bonus');
    expect(base.buff?.[1584], {Effect: 39, DataN: [1618, 1619, 1620], DataM: [50]}, 'dragonbone bonus');
    expect(base.buff?.[1586], {Effect: 27, DataN: [9], DataM: [15]}, 'dart bonus');
    expect(base.buff?.[1026], {Effect: 32, DataN: [2], DataM: [70], TypeTag: [21], round: 5, diejia: 5}, 'shared original poison');
    expect(base.buff?.[1066], {Effect: 22, DataN: [1026]}, 'original poison detonation list');
    expect(base.item?.[10358], {BuffSet: [2483], EquipType: 2}, 'poison armor');
    expect(base.skill?.[2483], {ID1: 248301, Probability1: 100}, 'poison armor skill');
    expect(base.feat?.[248301], {Trigger: 1, Target: 1, Buff1ID: [3853, 3864], Buff1Probability: 100}, 'poison armor passive');
    expect(base.buff?.[3853], {Effect: 46, DataN: [45], DataM: [3865]}, 'poison armor trigger');
    expect(base.buff?.[3865], {Effect: 1, DataN: [15], DataM: [400], round: 3, diejia: 0, Type: 1, TypeTag: [21], IsDebreak: 1, IsResist: 0}, 'poison armor damage and immunity reference');
    for (const id of [1777, 1779]) if (!base.skill[id].buffall?.includes(1026)) throw Error('圣渊神器原中毒资源引用已变更');
    if ([poisonID, blackNightDamageID].some(id => base.buff?.[id]) || [poisonID, poisonDescriptionID, swordBleedDescriptionID, swordBreakDescriptionID, blackNightDamageID].some(id => Object.prototype.hasOwnProperty.call(baseTexts, id))) {
      throw Error('圣渊神器本服配置 ID 冲突');
    }
  }
  function createOverlay(base, baseTexts = {}, project = view => view) {
    validate(base, baseTexts);
    const buff = {...base.buff}, skill = {...base.skill};
    const update = (id, fields) => { buff[id] = {...clone(base.buff[id]), ...fields}; };
    update(1576, {DataN:[values.manaReturn], localArtifactDrain:true, localArtifactRanged:true});
    update(1577, {DataM:[values.blackNightPenetration], withbuff:[blackNightDamageID]});
    buff[blackNightDamageID] = {...clone(base.buff[1577]), BuffID:blackNightDamageID, DataN:[38], DataM:[values.blackNightDamage]};
    skill[1775] = {...clone(base.skill[1775]), buffall:[...base.skill[1775].buffall, blackNightDamageID]};

    // Effect 45 triggers on outgoing hits. Only this sword has the shared cooldown.
    update(1578, {Effect:45, DataN:[values.swordChance], localArtifactSwordCooldown:values.swordCooldown});
    update(1579, {DataN:[values.swordBleedAttack], DataM:[values.swordBleedFixed], Description:swordBleedDescriptionID});
    update(1580, {IsDebreak:0, round:values.swordSealTurns});
    update(1581, {Effect:20, DataM:[-values.swordBreakFixed], Description:swordBreakDescriptionID});

    for (const id of [1582, 1585]) update(id, {DataM:[poisonID]});
    buff[poisonID] = {...clone(base.buff[3865]), BuffID:poisonID, Name:poisonID, Description:poisonDescriptionID,
      DataN:[values.poisonAttack], DataM:[values.poisonFixed], round:values.poisonTurns, diejia:values.poisonLayers};
    for (const id of [1583, 1584, 1586]) update(id, {localArtifactFinal:true});
    for (const id of [1777, 1779]) skill[id] = {...clone(base.skill[id]), buffall:base.skill[id].buffall.map(key => key === 1026 ? poisonID : key)};

    const view = project({tables:{...base, buff, skill}, texts:{...baseTexts, ...texts}});
    projectedTables.add(view.tables);
    return view;
  }
  function assertReplayVersion(version) {
    if (version !== VERSION) throw Error('录像计算版本不受支持，请使用当前版本生成的新录像；角色存档不受影响');
  }
  function withReplayVersion(req, version, fn) {
    assertReplayVersion(version);
    const cf = req('CFMgr'), tables = cf.dic;
    if (!projectedTables.has(tables)) throw Error('未找到圣渊神器回放配置视图');
    try {
      return combat.runSync(fn);
    } finally {
      cf.dic = tables;
    }
  }
  const nativeInstallations = new WeakMap();
  const combat = typeof module === 'object' && module.exports ? require('./combat-base.js') : globalThis.MapleCombatBase;
  function installNative(req) {
    const factory = req('StatusEffectFactory'), cf = req('CFMgr');
    if (nativeInstallations.has(factory)) return nativeInstallations.get(factory);
    const original = factory.createStatusEffect;
    const skill = req('DataSkill').prototype, originalDamage = skill.dmgAlgorithm, RawBonus = req('RawBonus');
    const entity = req('BattleEntity').prototype, originalDealDamage = entity.dealDamage, originalApplyDamage = skill.applyDamage;
    const finalEffects = new WeakMap(), manaEffects = new WeakMap();
    let damageContext = null, active = true;
    function track(effect, collection) {
      effect.apply = function() {
        let active = collection.get(this.target);
        if (!active) collection.set(this.target, active = new Set());
        active.add(this);
      };
      effect.dispose = function() { collection.get(this.target)?.delete(this); };
    }
    function swordCycle(effect, turns) {
      const trigger = effect.trigger, triggerEffect = effect.triggerEffect, tick = effect.afterPassiveUpdateTurn;
      let cooldown = 0, skipCurrentTurn = false;
      effect.trigger = function() {
        if (active && cooldown > 0) return;
        return trigger.apply(this, arguments);
      };
      effect.triggerEffect = function(target) {
        if (!active) return triggerEffect.apply(this, arguments);
        if (cooldown > 0) return;
        const result = triggerEffect.apply(this, arguments);
        // A successful roll consumes the shared cooldown even if immunity
        // later prevents the queued status. Failed probability consumes none.
        cooldown = turns;
        skipCurrentTurn = this.target.battleSystem.attacker === this.target;
        return result;
      };
      effect.afterPassiveUpdateTurn = function() {
        const result = tick.apply(this, arguments);
        if (active && cooldown > 0) {
          if (skipCurrentTurn) skipCurrentTurn = false;
          else cooldown--;
        }
        return result;
      };
    }
    function createStatusEffect(id) {
      const effect = original.apply(this, arguments);
      if (!active) return effect;
      if (Number(id) === 1578 && cf.getItem(id, 'buff').Effect === 45) effect.triggerMode = 1;
      if (Number(id) === 1578 && cf.getItem(id, 'buff').localArtifactSwordCooldown) swordCycle(effect, cf.getItem(id, 'buff').localArtifactSwordCooldown);
      if ([1583, 1584, 1586].includes(Number(id)) && cf.getItem(id, 'buff').localArtifactFinal === true) {
        // Per-status methods leave every other native Effect 27/39 untouched.
        track(effect, finalEffects);
      }
      if (Number(id) === 1576 && cf.getItem(id, 'buff').localArtifactDrain === true) track(effect, manaEffects);
      return effect;
    }
    function dmgAlgorithm() {
      if (!active) return originalDamage.apply(this, arguments);
      let amount = 0;
      for (const effect of finalEffects.get(this.owner) || []) {
        const key = effect.Effect === 39 ? this.id : this.get('Type');
        if (effect.dataN.includes(key)) amount += effect.dataM[0] * effect.numOverlap;
      }
      if (!amount) return originalDamage.apply(this, arguments);
      const bonus = new RawBonus(amount);
      this.skFinalDmgBonus.addRawBonus(bonus);
      try { return originalDamage.apply(this, arguments); }
      finally { this.skFinalDmgBonus.removeRawBonus(bonus); }
    }
    function dealDamage(amount, target, skillID) {
      if (!active) return originalDealDamage.apply(this, arguments);
      const context = damageContext, matches = context && context.source === this && context.target === target && context.skillID === skillID;
      const result = originalDealDamage.apply(this, arguments);
      if (matches) context.accepted = !result;
      return result;
    }
    function applyDamage(amount, target, feat, info, reflectedBy) {
      if (!active) return originalApplyDamage.apply(this, arguments);
      const source = this.owner, effects = manaEffects.get(source);
      if (!effects?.size || source === target || reflectedBy || !(amount > 0)) return originalApplyDamage.apply(this, arguments);
      const close = this.get('Iscloseatk'), ranged = effect => cf.getItem(effect.id, 'buff').localArtifactRanged === true;
      if (!close && !Array.from(effects).some(ranged)) return originalApplyDamage.apply(this, arguments);
      const previous = damageContext, context = {source, target, skillID: this.id, accepted: false};
      damageContext = context;
      try {
        const result = originalApplyDamage.apply(this, arguments);
        if (context.accepted) {
          let ratio = 0;
          for (const effect of effects) if (close || ranged(effect)) ratio += effect.dataN[0];
          combat.transferMana(source, target, amount, ratio);
        }
        return result;
      } finally { damageContext = previous; }
    }
    factory.createStatusEffect = createStatusEffect;
    skill.dmgAlgorithm = dmgAlgorithm;
    skill.applyDamage = applyDamage;
    entity.dealDamage = dealDamage;
    const token = {uninstall() {
      if (nativeInstallations.get(factory) !== token) return;
      // Later modules may still retain these wrappers. Disable our behavior
      // without removing their hooks; a reinstall must not double the effect.
      active = false;
      if (factory.createStatusEffect === createStatusEffect) factory.createStatusEffect = original;
      if (skill.dmgAlgorithm === dmgAlgorithm) skill.dmgAlgorithm = originalDamage;
      if (skill.applyDamage === applyDamage) skill.applyDamage = originalApplyDamage;
      if (entity.dealDamage === dealDamage) entity.dealDamage = originalDealDamage;
      nativeInstallations.delete(factory);
    }};
    nativeInstallations.set(factory, token);
    return token;
  }
  return Object.freeze({VERSION, values, itemIDs, poisonID, poisonDescriptionID, blackNightDamageID, texts,
    validate, createOverlay, assertReplayVersion, withReplayVersion, installNative});
});
