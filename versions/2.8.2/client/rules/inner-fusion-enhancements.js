(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (globalThis.LocalGame ||= {}).installInnerFusionEnhancements = factory;
})(function install(req, projection) {
  'use strict';
  const cf = req('CFMgr'), entity = req('BattleEntity').prototype, data = req('DataSkill').prototype;
  const skill = req('Skill').prototype, factory = req('StatusEffectFactory'), Raw = req('RawBonus');
  const artifacts = typeof module === 'object' && module.exports ? require('./shengyuan-artifacts.js') : globalThis.MapleShengyuanArtifacts;
  const has = (actor, id) => !!projection(actor)?.traitIds.includes(id);
  function wrap(proto, method, fn) {
    const original = proto[method];
    proto[method] = function (...args) { return fn.call(this, original, args); };
  }
  function withBonus(attr, delta, fn) {
    if (!delta) return fn();
    const bonus = new Raw(delta);
    attr.addRawBonus(bonus);
    try { return fn(); } finally { attr.removeRawBonus(bonus); }
  }

  const staticBonuses = new WeakMap();
  function sync(actor) {
    for (const [attr,bonus] of staticBonuses.get(actor) || []) attr.removeRawBonus(bonus);
    const bonuses = [];
    for (const [id,key,value] of [['1175:3','fistCo',20],['1916:3','nerfResistCh',40]]) {
      if (!has(actor,id)) continue;
      const bonus = new Raw(value);
      actor[key].addRawBonus(bonus);
      bonuses.push([actor[key],bonus]);
    }
    if (bonuses.length) staticBonuses.set(actor,bonuses);
    else staticBonuses.delete(actor);
  }

  // Native 嗜血 is one cast with three parallel states sharing the same clock.
  const bloodStates = cf.getItem(106201,'feat').Buff1ID;
  wrap(factory, 'createStatusEffect', function (original,args) {
    const effect = original.apply(this,args);
    const {id,pSkillID,caster} = effect;
    if (pSkillID === 1045 && [1010,1011,1141].includes(id) && has(caster,'1027:3')) effect.numRounds = 10;
    if (pSkillID === 1075 && id === 1035 && has(caster,'1032:1')) {
      // The transfer below replaces this source's original recovery-only bonus.
      effect.apply = effect.dispose = function() {};
    }
    if (pSkillID === 1062 && bloodStates.includes(id) && has(caster,'1029:3')) {
      effect.cantBeDispersed = true;
    }
    if (pSkillID === 1062 && id === 1024 && has(caster,'1029:3')) {
      // The universal direct-hit drain below replaces the native skill whitelist.
      effect._dn = [];
    }
    return effect;
  });
  wrap(entity, 'start', function (original,args) {
    const result = original.apply(this,args);
    if (has(this,'1029:3')) {
      for (const id of bloodStates) this.addStatusAtOnce(factory.createStatusEffect(id,this,this,1062));
    }
    return result;
  });
  wrap(entity, 'predictDmgObj', function (original,args) {
    const shield = this._isManaShieldOn && this.getStateByEffectID(1010);
    if (!shield || shield.pSkillID !== 1045 || !has(shield.caster,'1027:3')) return original.apply(this,args);
    const incoming = Math.min(Math.floor(args[0]), this.maxHpDmg || Infinity);
    const rate = (this.mpResistence.finalValue + 1) * (1 + this.getCurAutoValue());
    const absorbed = Math.min(incoming * .6, this.mp.remaining * rate);
    const cost = Math.floor(absorbed / rate);
    // Let native HP shields, mana conversion and death prediction process the remainder.
    const manaShield = this._isManaShieldOn, consumeMp = this.consumeMpSate;
    this._isManaShieldOn = 0;
    this.consumeMpSate = false;
    try {
      args[0] = incoming - absorbed;
      const predicted = original.apply(this,args);
      predicted.mp = Math.max(0,predicted.mp-cost);
      return predicted;
    } finally { this._isManaShieldOn = manaShield; this.consumeMpSate = consumeMp; }
  });
  // 真气护盾 converts absorbed damage directly to MP inside predictDmgObj,
  // including an immediate write when it breaks. 二命 already blocks recoverMp.
  wrap(entity, 'predictDmgObj', function (original,args) {
    if (!projection(this) || !this.shieldCh || !this.sd.remaining || !this.state238Data.length ||
        this.getStateByEffectID(3642)?.pSkillID !== 2419) return original.apply(this,args);
    const conversion = this.shieldCh;
    this.shieldCh = 0;
    try { return original.apply(this,args); } finally { this.shieldCh = conversion; }
  });

  // 神眷 and 缓伤 use the same native multiplier. Only 缓伤 owns a
  // persistent multiplier and a debt to be paid on later turns.
  wrap(data, 'doDamage', function (original,args) {
    const target = args[0];
    if (!has(target,'2418:2') || target.hasEffectType(234)) return original.apply(this,args);
    const ratio = target.reduceDmgRd, debt = target.dmgHp234x;
    target.reduceDmgRd = 1;
    target.dmgHp234x = [0,false];
    try { return original.apply(this,args); }
    finally {
      target.reduceDmgRd = ratio;
      target.dmgHp234x = debt;
    }
  });

  wrap(data, 'calculateDmg', function (original,args) {
    const actor = this.owner, target = args[0];
    let penetration = target.sex === 0 && has(actor,'1033:3') ? 33 : 0;
    const blood = has(actor,'1029:3') && actor.getStateByEffectID(1024);
    if (blood?.pSkillID === 1062) {
      const rage = actor.getStateByEffectID(1032)?.rageBonus;
      // The separate enhancement also has a defined ratio without the base passive.
      const row = cf.getItem(1032,'buff'), level = actor.getSkillLv(1029);
      penetration += rage ? 100 * rage.baseMultiplier :
        (1 - actor.hp.remaining / actor.hp.finalValue) * 100 / row.DataN[0] * cf.getLvDataAdj(level)[1032];
    }
    return withBonus(actor.penetration,penetration,() => original.apply(this,args));
  });

  // A runTurn has one fixed rider per struck target, including multi-segment moves.
  // Counters can run inside another actor's cast without entering runTurn themselves.
  let cast, hit, poisonHit;
  wrap(skill, 'runTurn', function (original,args) {
    const previous = cast;
    cast = {actor:args[0], paid:new Set()};
    try { return original.apply(this,args); } finally { cast = previous; }
  });
  wrap(data, 'applyDamage', function (original,args) {
    const previous = hit;
    hit = {actor:this.owner, target:args[1], skillId:this.id, reflect:!!args[4],
      fixed:args[2].get('SpecialLogic') === 1, consumed:false};
    try {
      const result = original.apply(this,args);
      if (hit.accepted && args[0] > 0 && this.get('Iscloseatk') && has(this.owner,'1032:1')) {
        const drain = this.owner.getStateByEffectID(1035);
        if (drain?.pSkillID === 1075) artifacts.transferMana(this.owner, args[1], args[0], drain.dataN[0]);
      }
      return result;
    } finally { hit = previous; }
  });
  wrap(entity, 'dealDamage', function (original,args) {
    const target = args[1];
    const reflected = hit?.reflect && hit.actor === this && hit.target === target && hit.skillId === args[2];
    if (target === this && !reflected || args[0] < 0) return original.apply(this,args);
    const direct = hit?.actor === this && hit.target === target &&
      hit.skillId === args[2] && !hit.consumed && !hit.reflect;
    if (direct) hit.consumed = true;
    const poison = poisonHit?.caster === this && poisonHit.target === target &&
      args[2] === 0 && !poisonHit.consumed;
    if (poison) poisonHit.consumed = true;
    const defense = has(target,'1028:2') ? target.mp.finalValue : 0;
    const damage = Math.max(0,args[0] - Math.floor(defense / (direct && !hit.fixed ? 10 : 25)));
    args[0] = damage;
    if (direct && args[4] && defense) args[4].dmg = Math.floor(damage);
    const resisted = original.apply(this,args);
    if (direct) hit.accepted = !resisted;
    if (resisted || this.isDead) return resisted;
    if (poison) this.heal(Math.floor(damage * .5));
    if (direct && !hit.fixed && has(this,'1029:3')) {
      const blood = this.getStateByEffectID(1024);
      if (blood?.pSkillID === 1062) this.heal(Math.floor(damage * blood.dataM[0] / 100));
    }
    if (direct && !target.isDead && has(this,'1030:2') && (cast?.actor !== this || !cast.paid.has(target))) {
      if (cast?.actor === this) cast.paid.add(target);
      // Emit a separate fixed-damage packet. Original splash, drain, delayed
      // damage and combo scaling must never reuse the rider as martial damage.
      const rider = Math.max(0,Math.floor(this.hp.finalValue/100) - Math.floor(defense/25));
      if (rider) {
        const resistedRider = original.call(this,rider,target,0);
        if (!resistedRider) this.battleSystem?.addDotInfo({target,dmg:-rider});
      }
    }
    return resisted;
  });

  // Native and grasp-generated penetration use different clocks.
  wrap(req('SEBase').prototype, 'updateRounds', function (original,args) {
    const before = this.round;
    const result = original.apply(this,args);
    if (this.round > before && !this.markfordeletion() && this.Effect === 110 &&
        this.dataN.includes(1037) && has(this.target,'1034:3')) {
      this.round = Math.min(this.round + 2,this.numRounds);
      if (this.round >= this.numRounds) this.setMarkForDeletion();
    }
    return result;
  });
  wrap(entity,'updateTurn',function (original,args) {
    const pierce = this.getStateByEffectID(2010);
    if (!this.isDead && Number.isFinite(pierce?.localFiveExpires) && has(this,'1034:3')) {
      const action = cf.localFiveSchoolCombat?.state(this).action;
      if (!action || pierce.localFiveCreationAction !== action.id) pierce.localFiveExpires -= 2;
    }
    return original.apply(this,args);
  });
  for (const name of ['PoisonA','PoisonB']) {
    const proto = req(name).prototype;
    wrap(proto,'calculateDmg',function (original,args) {
      return withBonus(this.target.poisonResistence,has(this.caster,'1907:3') ? -30 : 0,
        () => original.apply(this,args));
    });
    wrap(proto,'applyEffectDmg',function (original,args) {
      const previous = poisonHit;
      poisonHit = has(this.caster,'1907:3') ? {caster:this.caster,target:this.target,consumed:false} : null;
      try { return original.apply(this,args); } finally { poisonHit = previous; }
    });
  }
  // Native poison-dispel checks read the target's per-ID percentage during
  // the dispel. Add only the live poison caster's bonus for that attempt.
  for (const [name,method,owner] of [
    ['LionRoar','performSkill','_performer'], ['Ef241','apply','target'],
    ['DispersableNfChBonusEf','apply','target']
  ]) {
    wrap(req(name).prototype,method,function (original,args) {
      const target = this[owner], chances = target.debreakChByID, saved = [];
      for (const it = target.statusEffects.begin(); it.data; it.next()) {
        const poison = it.data, id = poison.id;
        if (![31,32].includes(poison.Effect) || !has(poison.caster,'1031:5') ||
            saved.some(entry => entry[0] === id)) continue;
        saved.push([id,chances[id]]);
        chances[id] = Math.min(100,(chances[id] || 0) + 60);
      }
      try { return original.apply(this,args); } finally {
        for (const [id,value] of saved) {
          if (value === undefined) delete chances[id]; else chances[id] = value;
        }
      }
    });
  }
  // Special 6 purges poison directly before attacking and skips the native
  // per-ID dispel table. Its removal must also honor the caster's resistance.
  let purge;
  wrap(skill,'beforeCalculateAtk',function (original,args) {
    const previous = purge;
    purge = this.feat.get('Special') === 6 ? this._performer : null;
    try { return original.apply(this,args); } finally { purge = previous; }
  });
  wrap(entity,'removeStatusEffect',function (original,args) {
    const effect = args[0];
    if (this === purge && [31,32].includes(effect.Effect) && has(effect.caster,'1031:5') &&
        this.battleSystem.getRand() < .6) return;
    return original.apply(this,args);
  });
  return {sync};
});
