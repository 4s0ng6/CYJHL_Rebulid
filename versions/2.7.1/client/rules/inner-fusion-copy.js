(function(factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else (globalThis.LocalGame ||= {}).installInnerFusionCopy = factory;
})(function install(req, projection) {
  'use strict';
  const cf = req('CFMgr'), Entity = req('BattleEntity').prototype, Skill = req('Skill').prototype;
  const MainSkill = req('MainSkill'), SpellGroup = req('SpellGroup');
  const sources = new WeakMap(), slotCache = new Map();
  const enhanced = actor => {
    const ids = projection(actor)?.traitIds;
    return ids?.includes('1302:1') && ids.includes('1302:3');
  };
  function sourceOf(actor, id) {
    const source = actor.battleSystem?.attacker;
    const actual = source?.getSkill(id);
    if (actual && sources.has(actual)) return sources.get(actual);
    for (const family of [actual?.mainSkillID, source?.attackSkillEquipped, source?.fistSkillEquipped,
      source?.neigongSkillID, source?.qingongSkillID]) {
      if (family && cf.getItem(family, 'skill')?.BigSkill?.includes(id)) return family;
    }
    // Unique parents also cover state-granted and quality-unlocked moves.
    const parents = Object.values(cf.getTable('skill')).filter(row => row.BigSkill?.includes(id));
    return parents.length === 1 ? parents[0].ID : null;
  }
  const copy = Entity.copySkill;
  Entity.copySkill = function(skillId) {
    const id = Number(skillId);
    if (!this.isCopycat || !enhanced(this) || this.isCopiedSkill(id)) return copy.apply(this, arguments);
    const row = cf.getItem(id, 'skill');
    if (!row || row.Type1 < 3) return;
    const get = cf.getItem;
    cf.getItem = function(key, table) {
      return table === 'skill' && Number(key) === id ? {...row, steal:1} : get.apply(this, arguments);
    };
    try { copy.call(this, id); } finally { cf.getItem = get; }
    if (this.isCpCandidate(id)) sources.set(this.getSkill(id), sourceOf(this, id));
  };

  function mastery(family) {
    if (!cf.getItem(family, 'skill_quality')?.[3]) return null;
    if (!slotCache.has(family)) {
      const rows = Object.values(cf.getTable('skill_Trick')).filter(row =>
        row.Trick_quality === 5 && row.Trick_use_quality <= 3 && row.Trick_use_skill.includes(family));
      // The native actor installs type 9 first, because it can add subspells.
      rows.sort((a, b) => Number(b.type === 9) - Number(a.type === 9));
      const groups = new Map(rows.map(row => [row.Trick_des_group, row.ID]));
      slotCache.set(family, [...groups.values()]);
    }
    return slotCache.get(family);
  }

  // Copying grants no persistent skills or knacks. Project the source family for
  // one original runTurn, including its hit tests, damage, state rolls and costs.
  const run = Skill.runTurn;
  Skill.runTurn = function(actor, target, skillId, ...args) {
    const id = Number(skillId), copied = actor.getSkill(id);
    if (!copied || !actor.isCopiedSkill(id) || !enhanced(actor)) return run.apply(this, arguments);
    const restore = [];
    function temporary(object, key, value) {
      const old = Object.getOwnPropertyDescriptor(object, key);
      Object.defineProperty(object, key, {configurable:true, writable:true, value});
      restore.push(() => { if (old) Object.defineProperty(object, key, old); else delete object[key]; });
    }
    let resetStatic = false;
    try {
      const stats = [actor.strength, actor.shenfa, actor.gengu, actor.perception];
      const finalMaximum = Math.max(...stats.map(stat => stat.finalValue));
      const baseMaximum = Math.max(...stats.map(stat => stat.baseValue));
      for (const stat of stats) {
        temporary(stat, 'finalValue', finalMaximum);
        temporary(stat, 'baseValue', baseMaximum);
      }
      const family = sources.get(copied), slots = family && mastery(family);
      if (slots) {
        // Action/equipment maintenance owns the real equipped school's ongoing
        // states. Move calculations below own the copied family's temporary view.
        const realSchool = actor._attackSkillEquipped, realGrasp = actor.skillGraspData;
        const realParent = actor.skills[family], realLevel = actor.skillID2Level[family];
        const outer = actor.withEquippedGrasp;
        temporary(actor, 'withEquippedGrasp', function (read) {
          const mark = restore.length;
          temporary(actor, 'withEquippedGrasp', outer);
          temporary(actor, '_attackSkillEquipped', realSchool);
          temporary(actor, 'skillGraspData', realGrasp);
          temporary(actor.skills, family, realParent);
          temporary(actor.skillID2Level, family, realLevel);
          try { return outer ? outer(read) : read(); }
          finally { while (restore.length > mark) restore.pop()(); }
        });
        resetStatic = true;
        const level = actor.getSkillLv(copied.mainSkillID);
        const parent = new MainSkill(family, level, 3);
        parent.attach(actor);
        const originalParent = copied.mainSkillID, quality = copied.quality;
        restore.push(() => { copied.mainSkillID = originalParent; copied.quality = quality; copied.updateAvailableFeats(); });
        parent.addUltimateSkill(copied);
        temporary(actor.skills, family, parent);
        temporary(actor.skillID2Level, family, level);
        temporary(actor, 'skillGraspData', {...actor.skillGraspData, [family]:{rare:3, slot:slots}});
        if (cf.getItem(family, 'skill').Type >= 4) temporary(actor, '_attackSkillEquipped', family);
        // A passive already attached by the actual loadout keeps its instance.
        const attach = actor.attachPassiveSkill, detach = actor.detachPassiveSkill;
        const passives = new Map();
        function withGroupPassives(fn) {
          const mark = restore.length;
          temporary(actor, 'attachPassiveSkill', function(key, ...rest) {
            if (passives.has(key)) return;
            if (this.getSkill(key)) { passives.set(key, null); return; }
            attach.call(this, key, ...rest);
            passives.set(key, this.getSkill(key));
          });
          temporary(actor, 'detachPassiveSkill', function(key) {
            if (!passives.has(key)) return detach.call(this, key);
          });
          try { return fn(); } finally { while (restore.length > mark) restore.pop()(); }
        }
        restore.push(() => {
          try { withGroupPassives(() => parent.removeAllSpellGroups()); }
          finally {
            for (const [key, instance] of passives) {
              if (instance && actor.getSkill(key) === instance) detach.call(actor, key);
            }
          }
        });
        withGroupPassives(() => {
          for (const slot of slots) {
            const group = new SpellGroup();
            group.id = slot;
            parent.addSpellGroup(group);
          }
          parent.enabled = true;
        });
      }
      return run.call(this, actor, target, id, ...args);
    } finally {
      for (let i = restore.length - 1; i >= 0; i--) restore[i]();
      // Final-grasp recalculates the attacker's sword coefficient during damage.
      if (resetStatic) cf.localFiveSchoolCombat?.finalGrasp?.syncStatic(actor);
    }
  };
});
