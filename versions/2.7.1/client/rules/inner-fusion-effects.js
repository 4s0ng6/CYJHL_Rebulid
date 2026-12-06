(function(root, factory) {
  const effects = factory();
  if (typeof module === 'object' && module.exports) module.exports = effects;
  else (root.LocalGame ||= {}).innerFusionEffects = effects;
})(globalThis, function() {
  'use strict';
  // IDs are native BuffNID entries in passive feats 116001, 161701, 116201
  // and 241901. Multiple traits can need one parent for different children.
  const traits = {
    '1117:1': {buffs:[2378,2288,3378,3379,3380,3381]},
    '1117:2': {buffs:[2391,2392], skills:[1992,1993]},
    '1117:3': {buffs:[2395], skills:[1994]},
    '1117:4': {buffs:[2289]},
    '1117:5': {buffs:[2388,2398,2732], group:true},
    '1119:1': {buffs:[1473]},
    '1119:2': {buffs:[1473,2056,2057]},
    '1119:3': {buffs:[2056,2057]},
    '1119:4': {skills:[1495]},
    '1124:1': {skills:[1887]},
    '1124:2': {buffs:[1047]},
    '1124:3': {buffs:[1047,2016]},
    '1124:4': {buffs:[1996]},
    '1124:5': {buffs:[1996], group:true},
    '2418:1': {buffs:[3641]},
    '2418:2': {buffs:[3646,3647]},
    '2418:3': {buffs:[3635,3934]},
    '2418:4': {buffs:[4023], skills:[2420]}
  };
  // These passive rows reference unrelated moves or their equipped grasp groups.
  // They belong to the equipped manual rather than the borrowed coefficient or move.
  const nativeOnly = {
    1117: [2388,2398,2732,3378,3379,3380,3381],
    1302: [2391,2395,4023]
  };

  function filterChildren(effect, children, has, coldHost) {
    // Source is the native passive skill passed to createStatusEffect. For
    // example the same defense/penetration state can also be applied by a
    // feat, a copied move or a different inner art.
    if (effect.pSkillID === 1617) {
      if (effect.id === 1473 && !has('1119:2')) return [];
      if (effect.id === 2019 && !has('1119:3')) return [];
    }
    if (effect.pSkillID === 1162) {
      if (effect.id === 1996 && !has('1124:4')) return [];
      if (effect.id === 1047)
        return children.filter(id => id === 2035 ? has('1124:2') : coldHost);
    }
    return children;
  }

  function decorateEffect(effect, has) {
    // Keep the native carrier and its cleanup for children. Its own property
    // contribution (or listener) is installed only if its trait was selected.
    const suppress = effect.pSkillID === 1617 &&
        ((effect.id === 1473 && !has('1119:1')) || (effect.id === 2019 && !has('1119:2'))) ||
      effect.pSkillID === 1162 &&
        ((effect.id === 1047 && !has('1124:3')) || (effect.id === 1996 && !has('1124:5')));
    if (suppress) {
      effect.apply = function() {};
      effect.dispose = function() {};
    }
  }

  function featValue(feat, key, value, has) {
    if (feat.id === 149501 && has('1119:4')) {
      // The active move grants its original Golden Body with its native
      // immunity and break lifecycle. Its separate target debuff and cleanse
      // are not part of the Golden Body buff.
      if (key === 'Buff1ID') return [];
      if (key === 'SpecialBuff') return [1363];
      if (key === 'SpecialProbability') return [value[0]];
    }
    return value;
  }

  function install(req, projection, managed) {
    const skill = req('Skill').prototype, calculate = skill.calculateAtk;
    const factory = req('StatusEffectFactory');
    // 穿透 holds the actual removed defense until it expires. A loadout
    // change must also detach or attach the instance in that pending list.
    const defenseByPassive = new Map([[1077,1037],[1926,2074],[1160,2378]]);
    const passive = req('BonusPassiveSkill').prototype;
    const attach = passive.attach, detach = passive.detach;
    function piercings(actor, defense) {
      const result = [];
      for (const it = actor.statusEffects.begin(); it.data; it.next()) {
        const effect = it.data;
        if (effect.Effect === 110 && effect.effectids?.includes(defense)) result.push(effect);
      }
      return result;
    }
    passive.detach = function() {
      const actor = this.owner, defense = defenseByPassive.get(this.id);
      if (this.id === 2419 && managed(actor) && this.statusEffects.includes(3635)) {
        // On natural expiry 3934 recreates the 承天之佑 marker. Removing
        // 缓伤 must also remove a marker renewed after the original grant.
        const renewal = actor.getStateByEffectID(3934), marker = actor.getStateByEffectID(3933);
        if (renewal?.caster === actor && renewal.pSkillID === this.id) renewal.dispose = function() {};
        if (marker?.caster === actor && marker.pSkillID === this.id) actor.removeStatusEffect(marker);
      }
      if (defense && managed(actor) && this.statusEffects.includes(defense)) {
        for (const piercing of piercings(actor,defense))
          piercing.effects = piercing.effects.filter(effect =>
            effect.id !== defense || effect.caster !== actor || effect.pSkillID !== this.id);
        const fallback = defense === 2378 && actor.getStateByEffectID(2394);
        if (fallback && fallback.caster === actor && fallback.pSkillID === this.id) actor.removeStatusEffect(fallback);
      }
      return detach.apply(this,arguments);
    };
    passive.attach = function(actor) {
      const result = attach.apply(this,arguments), defense = defenseByPassive.get(this.id);
      if (defense && managed(actor) && this.statusEffects.includes(defense)) {
        const live = actor.getStateByEffectID(defense);
        const piercing = live && piercings(actor,defense)[0];
        if (piercing && live.caster === actor && live.pSkillID === this.id) {
          actor.removeStatusEffect(live);
          piercing.effects.push(live);
          if (defense === 2378) actor.getStateByEffectID(2288)?.oppTurnUpdate();
        }
      }
      return result;
    };
    // These seven native immunities share the full hard-control list. Keep
    // its explicit exceptions and cover missed stuns with the native counters,
    // cleanse-on-apply and balanced disposal, including outside fusion.
    const immunity = req('Immunity').prototype, apply = immunity.apply;
    const fullControl = new Set([1070,1222,1279,1297,1342,1357,1470]);
    const hardControl = Object.values(req('CFMgr').getTable('buff'))
      .filter(row => row.Type === 1 && row.Effect === 6).map(row => row.BuffID);
    immunity.apply = function() {
      if (fullControl.has(this.id)) this._dn = [...new Set([...this.dataN, ...hardControl])];
      return apply.apply(this,arguments);
    };
    skill.calculateAtk = function() {
      const caster = this._performer, target = this._rival, state = projection(caster);
      if (!state || !target) return calculate.apply(this, arguments);
      // Native Skill.calculateAtk gives the defender 2038 immediately after
      // the melee resolve (1968). Only this branch hardcodes inner art 1119.
      const native = caster.neigongSkillID === 1119;
      if (native === state.traitIds.includes('1119:2')) return calculate.apply(this, arguments);
      const method = native ? 'addStatusAtOnce' : 'addStatusEffect';
      const own = Object.hasOwn(target, method), original = target[method];
      target[method] = function(effect) {
        if (native && effect.id === 2038 && effect.pSkillID === 1119 && effect.caster === caster) return false;
        const result = original.apply(this, arguments);
        if (!native && effect.id === 1968 && effect.pSkillID === 0 && effect.caster === target)
          target.addStatusAtOnce(factory.createStatusEffect(2038, caster, target, 1119));
        return result;
      };
      try { return calculate.apply(this, arguments); }
      finally {
        if (own) target[method] = original;
        else delete target[method];
      }
    };
  }

  return {traits, nativeOnly, filterChildren, decorateEffect, featValue, install};
});
