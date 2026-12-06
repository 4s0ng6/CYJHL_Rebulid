// Apply the server's equipped fusion loadout to this actor's original skills and
// passive triggers. Neither the shared configuration nor the save is edited.
(function(root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = req => factory(req, require('./inner-fusion-effects.js'), require('./inner-fusion-matches.js'),
      require('./inner-fusion-enhancements.js'), require('./inner-fusion-copy.js'));
  else (root.LocalGame ||= {}).installInnerFusionCombat = req =>
    factory(req, root.LocalGame.innerFusionEffects, root.LocalGame.installInnerFusionMatches,
      root.LocalGame.installInnerFusionEnhancements, root.LocalGame.installInnerFusionCopy);
})(globalThis, function install(req, effects, installMatches, installEnhancements, installCopy) {
  'use strict';
  const cf = req('CFMgr'), entity = req('BattleEntity').prototype;
  if (cf.localInnerFusion) return cf.localInnerFusion;
  const traits = {
    '1027:1':{skills:[1045]}, '1027:2':{},
    '1028:1':{buffs:[1031]},
    '1029:1':{skills:[1062],buffs:[1032]},
    '1030:1':{buffs:[1033]},
    '1031:1':{buffs:[1034,1066]}, '1031:3':{skills:[1065]}, '1031:4':{skills:[1178]},
    '1032:1':{buffs:[1035]}, '1032:2':{skills:[1046]},
    '1033:1':{buffs:[1036]}, '1033:2':{},
    '1034:1':{buffs:[1037]}, '1034:2':{skills:[1070,1174]},
    '1113:1':{buffs:[1062]}, '1113:2':{},
    '1175:1':{}, '1175:2':{buffs:[1087]},
    '1907:1':{buffs:[2080]}, '1907:2':{buffs:[2073]},
    '1916:1':{buffs:[2074]}, '1916:2':{buffs:[2075]},
    '1090:1':{}, '1090:2':{buffs:[2029]}, '1090:3':{skills:[1623]},
    '1114:1':{skills:[1280]}, '1114:2':{skills:[1406]}, '1114:3':{buffs:[1275]},
    '1116:1':{buffs:[1197]}, '1116:2':{buffs:[1199]}, '1116:3':{skills:[1323]}, '1116:4':{},
    '1118:1':{}, '1118:2':{buffs:[1454]}, '1118:3':{skills:[1432]},
    '1120:1':{buffs:[1046]}, '1120:2':{}, '1120:3':{buffs:[1485]},
    '1122:1':{skills:[1173]},
    '1302:1':{buffs:[1289]}, '1302:2':{skills:[1303],buffs:[2256,2391,2395,4023]},
    '1123:1':{}, '1123:2':{},
    '1125:1':{buffs:[1287]}, '1125:2':{skills:[1158]}, '1125:3':{skills:[1159]}, '1125:4':{},
    '1027:3':{}, '1028:2':{}, '1029:3':{}, '1030:2':{}, '1031:5':{},
    '1033:3':{}, '1034:3':{}, '1113:3':{}, '1175:3':{}, '1907:3':{},
    '1916:3':{}, '1302:3':{}, '1119:5':{},
    '1353:1':{}, '1354:1':{}, '1355:1':{}, '1356:1':{}, '1356:2':{},
    ...effects.traits
  };
  const states = new WeakMap(), passives = new WeakMap(), grantedSkills = new WeakMap();
  const artOf = id => Number(id.split(':')[0]);
  function active(actor) {
    const state = states.get(actor);
    return state?.skillId === Number(actor?.neigongSkillID) ? state : null;
  }
  // Called only after the native level and its learned replacements are exhausted.
  // Supply a combat level for selected donors without creating a learned manual.
  function borrowedLevel(actor, id) {
    const state = active(actor);
    return state?.extra.some(trait => artOf(trait) === Number(id)) ? actor.getSkillLv(state.skillId) : 0;
  }
  function allowed(state, id) { return state.traitIds.includes(id); }
  function forArt(ids, art, field) {
    return new Set(ids.filter(id => artOf(id) === art).flatMap(id => traits[id]?.[field] || []));
  }

  // PassiveSkill.attach reads one feat synchronously. Filter its original
  // BuffNID columns at that read, retaining their order, probabilities and
  // native attach/dispose lifecycle.
  let scopedFeat;
  const getItem = cf.getItem;
  cf.getItem = function(id, table) {
    return table === 'feat' && scopedFeat?.ID === Number(id) ? scopedFeat : getItem.apply(this, arguments);
  };
  function scopedPassive(art, passiveId, state, fn, borrower) {
    const feat = cf.getItem(cf.getItem(passiveId,'skill').ID1,'feat');
    if (!feat) return fn();
    const keep = forArt(state.traitIds, art, 'buffs'), all = forArt(Object.keys(traits), art, 'buffs');
    const projected = {...feat};
    for (let i = 1; i <= 5; i++) {
      const key = 'Buff' + i + 'ID';
      projected[key] = feat[key].filter(id => {
        if (state.suppressed) return false;
        if (art === 1124 && art === state.skillId && id === 1047) return true;
        if (effects.nativeOnly[art]?.includes(id) || !all.has(id)) return art === state.skillId;
        // Native passive detach removes by buff ID. A donor sharing the base's
        // 2391/2395/4023 must never replace or subsequently detach its instance.
        if (borrower && borrower.getStateByEffectID(id)?.caster === borrower) return false;
        return keep.has(id);
      });
    }
    const previous = scopedFeat;
    scopedFeat = projected;
    try { return fn(); } finally { scopedFeat = previous; }
  }
  const attach = entity.attachPassiveSkill;
  entity.attachPassiveSkill = function(id, art) {
    const state = active(this);
    if (!state || art !== state.skillId) return attach.apply(this, arguments);
    return scopedPassive(art, id, state, () => attach.call(this, id, art));
  };
  function clearBorrowed(actor) {
    for (const skill of grantedSkills.get(actor) || [])
      if (actor.getSkill(skill.id) === skill) actor.setSkill(skill.id,0);
    grantedSkills.delete(actor);
    const entries = passives.get(actor);
    if (!entries) return;
    passives.delete(actor);
    for (const {instance, borrowedSkill} of entries) {
      instance.detach();
      if (borrowedSkill && actor.skills[instance.id] === instance) delete actor.skills[instance.id];
    }
  }
  function addBorrowed(actor) {
    const state = active(actor);
    if (!state || passives.has(actor)) return;
    const entries = [];
    passives.set(actor, entries);
    for (const art of new Set(state.extra.map(artOf))) {
      if (!forArt(state.extra, art, 'buffs').size) continue;
      const id = cf.getItem(art, 'skill').Passivetrigger;
      if (!id) continue;
      const instance = req('PassiveSkillFactory').createPassiveSkill(id);
      instance.mainSkillID = art;
      const borrowedSkill = !actor.skills[id];
      if (borrowedSkill) actor.skills[id] = instance;
      entries.push({instance, borrowedSkill});
      scopedPassive(art, id, state, () => instance.attach(actor), actor);
    }
  }
  const update = entity.updateUltimateSkills;
  entity.updateUltimateSkills = function() {
    const result = update.apply(this, arguments), state = active(this);
    if (!state) return result;
    const removed = forArt(state.removed, state.skillId, 'skills');
    for (const key of ['ultimateSkills','fistUltimateSkills']) this[key] = this[key].filter(id => !removed.has(id));
    const borrowedMoves = new Set();
    for (const trait of state.extra) {
      const donor = artOf(trait), level = this.getSkillLv(donor);
      for (const id of traits[trait]?.skills || []) {
        const condition = cf.getTable('skill_condition')?.[id]?.usecondition;
        if (level <= 0 || condition?.length && this.getSkillLv(condition[1]) < condition[2]) continue;
        if (!this.getSkill(id)) {
          this.setSkill(id,level);
          const skill = this.getSkill(id);
          skill.mainSkillID = donor;
          if (!grantedSkills.has(this)) grantedSkills.set(this,[]);
          grantedSkills.get(this).push(skill);
        }
        borrowedMoves.add(id);
      }
    }
    // An upgraded move may have been granted later by the same trait.
    for (const id of borrowedMoves) {
      if (this.isReplaced(id) || this.ultimateSkills.includes(id)) continue;
      this.ultimateSkills.push(id);
      this.fistUltimateSkills.push(id);
      this.checkAdd2Cd(id);
    }
    return result;
  };
  // Resolve split compound states per instance, including their own delayed
  // triggers. Other actors using the same native buff row retain its original.
  const factory = req('StatusEffectFactory'), createEffect = factory.createStatusEffect;
  factory.createStatusEffect = function(id, caster) {
    const effect = createEffect.apply(this, arguments), state = active(caster);
    if (!state) return effect;
    const has = key => allowed(state,key);
    effects.decorateEffect(effect, has);
    const originalChildren = cf.getItem(id, 'buff').withbuff;
    const children = effects.filterChildren(effect, originalChildren, has, !state.suppressed && state.skillId === 1124);
    if (children !== originalChildren) {
      effect.applyAllEffects = function() {
        this.apply();
        for (const child of children) {
          const next = factory.createStatusEffect(child,this.caster,this.target,this.pSkillID);
          if (this.target.addStatusAtOnce(next)) this.sideEffects.push(next);
        }
      };
    }
    return effect;
  };
  const feat = req('Feat').prototype, getFeat = feat.get;
  feat.get = function(key) {
    const value = getFeat.apply(this,arguments), state = active(this.dataSkill?.owner);
    return state ? effects.featValue(this,key,value,id => allowed(state,id)) : value;
  };
  effects.install(req, active, actor => states.has(actor));
  const matches = installMatches(req, active);
  const enhancements = installEnhancements(req, active);
  installCopy(req, active);
  let constructing;
  const rest = entity.restMainSkill;
  entity.restMainSkill = function(field, id) {
    if (field !== '_neigongSkillID') return rest.apply(this, arguments);
    if (constructing && !states.has(this)) states.set(this,constructing);
    const rebuildMoves = grantedSkills.has(this);
    clearBorrowed(this);
    const result = rest.apply(this,arguments);
    addBorrowed(this);
    enhancements.sync(this);
    if (states.has(this)) matches.syncSpecial(this);
    // Equipment refresh can reattach the same host after the native factory
    // built its action list. Restore the actual moves behind those menu IDs.
    if (rebuildMoves) this.updateUltimateSkills();
    return result;
  };
  const utils = req('MadUtils'), create = utils.createPlayerBattleEntity;
  utils.createPlayerBattleEntity = function(data) {
    const old = constructing;
    constructing = data.innerFusion || null;
    try { return create.apply(this, arguments); } finally { constructing = old; }
  };
  function apply(actor, projection) {
    if (!actor || (!states.has(actor) && !projection)) return;
    const old = states.get(actor);
    if (old === projection || (old && projection && old.skillId === projection.skillId && !!old.suppressed === !!projection.suppressed &&
        old.traitIds.length === projection.traitIds.length && old.traitIds.every((id,i) => id === projection.traitIds[i]))) return;
    const equippedGroups = new Set();
    for (const id of [actor.attackSkillEquipped,actor.fistSkillEquipped,actor.qingongSkillID,actor.neigongSkillID])
      for (const group of actor.getSkill(id)?.spellGroups || []) if (group.enabled) equippedGroups.add(group);
    for (const group of equippedGroups) group.enabled = false;
    clearBorrowed(actor);
    const art = Number(actor.neigongSkillID), passive = actor.getSkill(art)?.get('Passivetrigger');
    if (passive) actor.detachPassiveSkill(passive);
    // Keep the actor managed while its native defense is restored under
    // any still-active penetration. active() already returns null here.
    states.set(actor,projection);
    if (passive) actor.attachPassiveSkill(passive,art);
    addBorrowed(actor);
    enhancements.sync(actor);
    for (const group of equippedGroups) group.enabled = true;
    actor.updateUltimateSkills();
    matches.syncSpecial(actor);
    if (!projection) states.delete(actor);
  }
  return cf.localInnerFusion = {apply, active, borrowedLevel, traits};
});
