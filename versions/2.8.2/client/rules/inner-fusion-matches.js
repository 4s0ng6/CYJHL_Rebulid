(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (globalThis.LocalGame ||= {}).installInnerFusionMatches = factory;
})(function install(req, projection) {
  'use strict';
  const cf = req('CFMgr');
  if (cf.localInnerFusionMatches) return cf.localInnerFusionMatches;

  // The native attack's Group lists the source art and its original coefficient.
  // Grade checks continue to use that source art. Special effects of the full
  // and fourth-volume manuals are distinct from their coefficient entries.
  const group = {
    1027: '1027:2', 1033: '1033:2', 1113: '1113:2', 1175: '1175:1', 1090: '1090:1',
    1116: '1116:4', 1117: '1117:5', 1118: '1118:1', 1119: '1119:5', 1120: '1120:2', 1123: '1123:1',
    1125: '1125:4', 1353: '1353:1', 1354: '1354:1', 1355: '1355:1', 1356: '1356:1'
  };
  // A reverse grasp check requires the equipped inner manual. Borrowed
  // coefficient and special-effect checks pass their trait IDs explicitly.
  function held(actor, source, traitId) {
    const loadout = projection(actor);
    if (!loadout) return Number(actor.neigongSkillID) === source;
    if (traitId) return loadout.traitIds.includes(traitId);
    return !loadout.suppressed && Number(actor.neigongSkillID) === source;
  }
  function wrap(proto, method, decorate) {
    const original = proto[method];
    proto[method] = function (...args) { return decorate.call(this, original, args); };
  }
  // The native multiplier chooses the largest matching Group, falls back to
  // weapon-kind bonuses, then applies its normal coefficients. Scope its
  // equipment query to this synchronous call, including exceptional exits.
  function withGroups(actor, fn) {
    const loadout = projection(actor);
    if (!loadout) return fn();
    const own = Object.getOwnPropertyDescriptor(actor, 'isSkillEquipped'), original = actor.isSkillEquipped;
    actor.isSkillEquipped = function (id) {
      const trait = group[id];
      if (trait) return loadout.traitIds.includes(trait);
      if (loadout.suppressed && Number(id) === loadout.skillId) return false;
      return original.call(this, id);
    };
    try { return fn(); } finally {
      if (own) Object.defineProperty(actor, 'isSkillEquipped', own);
      else delete actor.isSkillEquipped;
    }
  }
  wrap(req('DataSkill').prototype, 'getFDmgMult', function (original, args) {
    const actor = this.owner, loadout = projection(actor);
    return withGroups(actor, () => {
      const result = original.apply(this,args);
      if (!loadout || !loadout.traitIds.some(id => id === '1120:1' || id === '1124:5')) return result;
      const sword = loadout.traitIds.includes('1120:1') && this.get('Type') === 7 && actor.getStateByEffectID(1046);
      const cold = loadout.traitIds.includes('1124:5') && actor.getStateByEffectID(1996);
      const swordBonus = sword?.pSkillID === 1161 ? sword.dataM[0] / 100 : 0;
      const coldBonus = cold?.pSkillID === 1162 && cold.dataN.includes(this.id) ? cold.dataM[0] * cold.numOverlap / 100 : 0;
      if (!swordBonus && !coldBonus) return result;
      let groupBonus = 0;
      for (const pair of this.get('Group')) {
        const [id, value] = pair.split(':').map(Number);
        if (actor.isSkillEquipped(id) && actor.getSkillLv(id) >= actor.getSkillLv(this.id) - 10)
          groupBonus = Math.max(groupBonus,value || 0);
      }
      // Native uses Group before weapon-kind, and adds the cold bonus separately.
      return result + (Math.max(groupBonus,swordBonus,coldBonus) - (groupBonus || swordBonus) - coldBonus);
    });
  });

  // These original spell parameters are lists of equipment identifiers. Other
  // parameters may contain identical integers as state IDs and remain opaque.
  for (const [name, field] of [
    ['Spell23', 'parameterM'], ['Spell27', 'parameterN'], ['Spell53', 'parameterN'],
    ['Spell57', 'parameterN'], ['Spell58', 'parameterN'], ['Spell61', 'parameterN']
  ]) {
    const proto = req(name).prototype;
    wrap(proto, 'get', function (original, args) {
      const ids = original.apply(this, args);
      if (args[0] !== field || !Array.isArray(ids) || !this.owner) return ids;
      const loadout = projection(this.owner);
      if (!loadout?.suppressed) return ids;
      return ids.map(id => id === loadout.skillId ? -1 : id);
    });
  }
  wrap(req('Spell58').prototype, 'applyToSkill', function (original, args) {
    return withGroups(this.owner, () => original.apply(this, args));
  });

  for (const [name, method] of [['Ef118', 'apply'], ['Ef226', 'trigger']]) {
    wrap(req(name).prototype, method, function (original, args) {
      const loadout = projection(this.target);
      if (!loadout?.suppressed) return original.apply(this, args);
      const list = this.dataM;
      if (!list.includes(loadout.skillId)) return original.apply(this, args);
      const mapped = list.map(id => id === loadout.skillId ? -1 : id);
      const own = Object.getOwnPropertyDescriptor(this, 'dataM');
      Object.defineProperty(this, 'dataM', {value: mapped, configurable: true});
      try { return original.apply(this, args); } finally {
        if (own) Object.defineProperty(this, 'dataM', own);
        else delete this.dataM;
      }
    });
  }
  const specialSources = {2688:1123,2690:1356}, fusedCarriers = new WeakSet();
  function specialMatches(effect, source) {
    const actor = effect.target;
    return held(actor,source,source+':2') && !actor._unarmedWeapon &&
      actor.getSkill(effect.pSkillID)?.mainSkillID === actor.attackSkillEquipped &&
      actor.getSkillLv(actor.attackSkillEquipped) - actor.getSkillLv(source) <= 10;
  }
  function releaseSpecial(effect) {
    effect.isAdd = false;
    fusedCarriers.delete(effect);
    const actor = effect.target;
    // Four-volume, full-manual and native 玄渊魔典 states share children.
    // A surviving carrier keeps them even when it granted them first.
    const others = [2688,2689,2690].map(id => actor.getStateByEffectID(id)).filter(e => e?.isAdd);
    for (const id of effect.dataM) {
      const child = actor.getStateByEffectID(id);
      if (child?.caster === actor && child.pSkillID === effect.pSkillID && !others.some(e => e.dataM.includes(id)))
        actor.removeStatusEffect(child);
    }
  }
  const special = req('Ef174').prototype;
  wrap(special, 'oppTurnUpdate', function (original, args) {
    const source = specialSources[this.id], actor = this.target;
    if (!source || !projection(actor)) return original.apply(this, args);
    if (!specialMatches(this,source)) {
      if (this.isAdd) releaseSpecial(this);
      return;
    }
    if (this.isAdd) return;
    for (const id of this.dataM) req('BattleUtils').triggerStateAtOnce(id, actor, actor, this.pSkillID, true);
    this.isAdd = true;
    fusedCarriers.add(this);
  });
  wrap(special, 'dispose', function (original,args) {
    if (specialSources[this.id] && this.isAdd && (fusedCarriers.has(this) || projection(this.target))) releaseSpecial(this);
    return original.apply(this,args);
  });
  held.syncSpecial = function(actor) {
    for (const id of [2688,2690]) {
      const effect = actor.getStateByEffectID(id);
      if (effect?.isAdd && !specialMatches(effect,specialSources[id])) releaseSpecial(effect);
      else if (effect && !projection(actor)) fusedCarriers.delete(effect);
    }
  };
  cf.localInnerFusionMatches = held;
  return held;
});
