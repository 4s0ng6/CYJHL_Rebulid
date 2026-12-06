(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MapleShengyuanArtifacts = api;
})(typeof globalThis === 'object' ? globalThis : this, function() {
  'use strict';
  // Version-owned balance views and narrow native adapters. Item eligibility,
  // equipment instances and the original status lifecycle remain native.
  const VERSION = 'shengyuan-artifacts-v25';
  const FIFTH_VERSION = 'shengyuan-artifacts-v5';
  const FOURTH_VERSION = 'shengyuan-artifacts-v4';
  const THIRD_VERSION = 'shengyuan-artifacts-v3';
  const SECOND_VERSION = 'shengyuan-artifacts-v2';
  const PREVIOUS_VERSION = 'shengyuan-artifacts-v1';
  const versions = Object.freeze([VERSION]);
  const poisonID = 9301001;
  const poisonDescriptionID = 9301002;
  const swordBleedDescriptionID = 9301003, swordBreakDescriptionID = 9301004;
  const blackNightDamageID = 9301005;
  const values = Object.freeze({manaReturn: 8, swordChance: 60, poisonAttack: 15, poisonFixed: 400,
    poisonTurns: 3, poisonLayers: 2, swordBleedAttack: 100, swordBleedFixed: 400, swordBreakFixed: 30,
    swordCooldown: 2, swordSealTurns: 2, blackNightPenetration: 10, blackNightDamage: 15});
  const itemIDs = Object.freeze([7761, 7762, 7763, 7764, 7765, 7766]);
  const previousTexts = Object.freeze({
    2302984: '形状古怪的拳套，材质特殊，近身攻击造成伤害后可回复自身内力。',
    12794: '【本服平衡】近身攻击命中后，按本次结算伤害的8%回复自身内力，超时额外增伤不计入回内基数。',
    12796: '【本服平衡】攻击命中后有30%概率随机施加流血、封穴或破甲，持续3回合。',
    12797: '【本服平衡】攻击命中后附加圣渊之毒，每层每回合造成攻击力8%的毒伤，持续3回合，最多3层。受原毒伤增益、毒抗及最终伤害加成影响。',
    12798: '鞭法伤害加成15%，龙骨鞭法及本门绝招另加50%，在原伤害乘区内结算；生效的武学搭配增益仍优先于通用鞭法加成。',
    12799: '【本服平衡】攻击命中后附加圣渊之毒，每层每回合造成攻击力8%的毒伤，持续3回合，最多3层。受原毒伤增益、毒抗及最终伤害加成影响；暗器伤害加成15%。',
    [poisonID]: '圣渊之毒',
    [poisonDescriptionID]: '每层每回合受到施毒者攻击力8%的毒伤，持续3回合，最多3层。受原毒伤增益、毒抗及最终伤害加成影响。'
  });
  const thirdTexts = Object.freeze({...previousTexts,
    2302984: '形状古怪的拳套，材质特殊，近身攻击造成伤害后可汲取对方内力为己用。',
    12794: '【本服平衡】近身攻击命中后汲取本次结算伤害8%的内力，按双方内力境界及自身回复抑制折算；敌方扣内与自身回内同量，受剩余内力及可回复量限制。超时额外增伤不计入基数。',
    12795: '【本服平衡】破防+10，伤害加成15%，与玉女心经（月华空灵诀）的伤害加成相加。PVP破防按原系数0.8折算。',
    12796: '【本服平衡】攻击命中后有60%概率随机施加一种负面：流血（每回合400＋攻击力100%的伤害）、封穴或破甲（防御降低20%），持续3回合。',
    12797: '【本服平衡】攻击命中后附加圣渊之毒，每层每回合造成400＋攻击力15%的伤害，持续3回合，最多2层。与毒甲特殊毒同类，不可驱散，不受毒伤增益、毒抗及天绝地灭影响；保留原最终伤害加成及状态免疫。',
    12798: '【本服平衡】鞭法最终伤害加成15%，龙骨鞭法及本门绝招另加50%，同属原最终伤害加成区。可与武学搭配增益同时生效。',
    12799: '【本服平衡】攻击命中后附加圣渊之毒，每层每回合造成400＋攻击力15%的伤害，持续3回合，最多2层。驱散与免疫规则同毒甲特殊毒；暗器最终伤害加成15%。',
    [poisonDescriptionID]: '每层每回合受到400＋施毒者攻击力15%的伤害，持续3回合，最多2层。不可驱散，不受毒伤增益、毒抗及天绝地灭影响；保留原最终伤害加成及状态免疫。',
    [swordBleedDescriptionID]: '每回合受到400＋施加者攻击力100%的流血伤害，持续3回合。受原最终伤害加成影响。',
    [swordBreakDescriptionID]: '防御降低20%，持续3回合。'
  });
  const secondTexts = {...thirdTexts,12796:thirdTexts[12796].replace('有60%','有50%').replace('降低20%','降低60%'),
    [swordBreakDescriptionID]:'防御降低60%，持续3回合。'};
  const texts = Object.freeze({...thirdTexts,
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
  const viewFamilies = new WeakMap(), textViews = new WeakMap(), activeViews = new WeakMap();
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
  function project(baseTables, baseTexts, version) {
    const current = version !== PREVIOUS_VERSION, latest = version === VERSION || version === FOURTH_VERSION;
    const tables = {...baseTables, buff: {...baseTables.buff}, skill: {...baseTables.skill}};
    for (const id of [1576, 1578, 1582, 1585]) tables.buff[id] = clone(baseTables.buff[id]);
    tables.buff[1576].DataN = [current ? values.manaReturn : 8];
    // The captured Effect 87 registers on the wearer's incoming-hit list and
    // targets that same wearer. Use the native outgoing-hit trigger instead;
    // installNative keeps its original one-of-three selection behavior.
    tables.buff[1578].Effect = 45;
    tables.buff[1578].DataN = [current ? (version === SECOND_VERSION ? 50 : values.swordChance) : 30];
    tables.buff[1582].DataM = [poisonID];
    tables.buff[1585].DataM = [poisonID];
    tables.buff[poisonID] = {...clone(baseTables.buff[current ? 3865 : 1026]), BuffID: poisonID, Name: poisonID, Description: poisonDescriptionID,
      Effect: current ? 1 : 31, DataN: [current ? values.poisonAttack : 8], DataM: [current ? values.poisonFixed : 0], round: current ? values.poisonTurns : 3, diejia: current ? values.poisonLayers : 3};
    if (current) {
      tables.buff[1576].localArtifactDrain = true;
      if (latest) tables.buff[1576].localArtifactRanged = true;
      tables.buff[1577] = {...clone(baseTables.buff[1577]), DataM: [values.blackNightPenetration], withbuff: [blackNightDamageID]};
      // Attribute 38 is the native fdmgBonus used by GenderAttackBuff (1036).
      // A separate native child preserves Jade Maiden's conditional bonus,
      // adds fifteen points, and is removed with the equipment parent.
      tables.buff[blackNightDamageID] = {...clone(baseTables.buff[1577]), BuffID: blackNightDamageID,
        DataN: [38], DataM: [values.blackNightDamage]};
      tables.skill[1775] = {...clone(baseTables.skill[1775]), buffall: [...baseTables.skill[1775].buffall, blackNightDamageID]};
      tables.buff[1579] = {...clone(baseTables.buff[1579]), DataN: [values.swordBleedAttack], DataM: [values.swordBleedFixed], Description: swordBleedDescriptionID};
      tables.buff[1581] = {...clone(baseTables.buff[1581]), DataM: [version === SECOND_VERSION ? -60 : -20], Description: swordBreakDescriptionID};
      if (latest) {
        tables.buff[1578].localArtifactSwordCooldown = values.swordCooldown;
        tables.buff[1580] = {...clone(baseTables.buff[1580]), IsDebreak: 0, round: values.swordSealTurns};
        // Native Effect 20 adds a fixed attribute value; Effect 2 multiplies it.
        // Keep defense attribute 10 and the original status/removal lifecycle.
        tables.buff[1581].Effect = 20;
        tables.buff[1581].DataM = [-values.swordBreakFixed];
      }
      // Only these equipment passives migrate from the coefficient pool to
      // the native fdmgBonus + skFinalDmgBonus pool. Keep their native IDs,
      // skill filters and withbuff attachment/disposal relationship.
      for (const id of [1583, 1584, 1586]) tables.buff[id] = {...clone(baseTables.buff[id]), localArtifactFinal: true};
    }
    // The original resource loader follows skill.buffall for status visuals.
    // Reuse the original poison's animation/icon, but load the dedicated row.
    for (const id of [1777, 1779]) tables.skill[id] = {...clone(baseTables.skill[id]), buffall: baseTables.skill[id].buffall.map(id => id === 1026 ? poisonID : id)};
    return {tables, texts: {...baseTexts, ...(latest ? texts : version === THIRD_VERSION ? thirdTexts : version === SECOND_VERSION ? secondTexts : previousTexts)}};
  }
  function createOverlay(baseTables, baseTexts = {}, version = VERSION, projectView = view => view) {
    if (!versions.includes(version)) throw Error('不支持的圣渊神器叠加版本：' + String(version));
    validate(baseTables, baseTexts);
    if (version !== VERSION) throw Error('旧计算版本不受支持；仅兼容 2.0.0 及以后的存档');
    const views = new Map([[VERSION, projectView(project(baseTables, baseTexts, VERSION), VERSION)]]);
    for (const view of views.values()) { viewFamilies.set(view.tables, views); textViews.set(view.tables, view.texts); }
    return views.get(version);
  }
  function assertReplayVersion(version) {
    if (version !== VERSION) throw Error('录像计算版本不受支持，请使用当前版本生成的新录像；角色存档不受影响');
  }
  function withReplayVersion(req, version, fn) {
    const selected = version;
    assertReplayVersion(selected);
    if (typeof fn !== 'function' || Object.prototype.toString.call(fn) === '[object AsyncFunction]') throw Error('神器回放规则上下文只支持同步操作');
    const cf = req('CFMgr'), previous = cf.dic;
    const previousActive = activeViews.get(cf), views = previousActive || viewFamilies.get(previous);
    if (!views) throw Error('未找到圣渊神器回放配置视图');
    activeViews.set(cf, views);
    cf.dic = views.get(selected).tables;
    try {
      const result = fn();
      if (result && typeof result.then === 'function') throw Error('神器回放规则上下文不能跨越异步操作');
      return result;
    } finally { cf.dic = previous; if (previousActive) activeViews.set(cf, previousActive); else activeViews.delete(cf); }
  }
  const nativeInstallations = new WeakMap();
  // Spell95 folds the target's degree. Native recovery folds the receiver's
  // degree and healing resistance. Transfer only the amount both can settle.
  function transferMana(source, target, amount, ratio) {
    if (source.isDead || source.consumeMpSate || source.hasEffectType(238)) return;
    const targetAdjusted = Math.floor(Math.floor(amount * ratio / 100) / (1 + target.getCurAutoValue()));
    const suppression = 1 - Math.min(100, source.mpHealResist.finalValue) / 100;
    const recovered = Math.floor(targetAdjusted * suppression / (1 + source.getCurAutoValue()));
    const transfer = Math.max(0, Math.min(recovered, Math.floor(target.mp.remaining), Math.floor(source.mp.limit - source.mp.remaining)));
    if (transfer > 0) { target.mp.remaining -= transfer; source.mp.remaining += transfer; }
  }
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
          transferMana(source, target, amount, ratio);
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
  const installations = new WeakMap();
  function install(req, projectView) {
    const cf = req('CFMgr'), lang = req('LangMgr');
    if (installations.has(cf)) return installations.get(cf);
    const original = {init: cf.init, getText: lang.getText};
    let overlay = null, baseTables = cf.dic;
    function apply() {
      if (overlay && cf.dic === overlay.tables) return;
      if (!cf.dic?.skill) return;
      baseTables = cf.dic;
      overlay = createOverlay(baseTables, lang.dic || {}, VERSION, projectView);
      cf.dic = overlay.tables;
    }
    function init() { const result = original.init.apply(this, arguments); if (this === cf) apply(); return result; }
    function getText(id) {
      const activeTexts = textViews.get(cf.dic) || texts;
      return Object.prototype.hasOwnProperty.call(activeTexts, id) ? activeTexts[id] : original.getText.apply(this, arguments);
    }
    apply(); cf.init = init; lang.getText = getText;
    const native = installNative(req);
    const token = {get tables() { return overlay?.tables || cf.dic; }, uninstall() {
      if (installations.get(cf) !== token) return;
      if (overlay && cf.dic === overlay.tables) cf.dic = baseTables;
      if (cf.init === init) cf.init = original.init;
      if (lang.getText === getText) lang.getText = original.getText;
      native.uninstall();
      installations.delete(cf);
    }};
    installations.set(cf, token);
    return token;
  }
  return Object.freeze({VERSION, FIFTH_VERSION, FOURTH_VERSION, THIRD_VERSION, SECOND_VERSION, PREVIOUS_VERSION, versions, values, itemIDs, poisonID, poisonDescriptionID, blackNightDamageID, texts, validate, createOverlay, assertReplayVersion, withReplayVersion, installNative, install, transferMana});
});
