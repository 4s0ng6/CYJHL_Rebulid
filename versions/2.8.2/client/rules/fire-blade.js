(function (root, factory) {
  const rules = factory();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleFireBlade = rules;
})(globalThis, function () {
  'use strict';
  const school = 1233, blaze = 1250, inferno = 2175, burn = 1149, scald = 9290300;
  const family = [school, blaze, inferno], grades = ['初','通','巧','精','极'];
  // Native buff ID → [Effect, Name text ID]. The displayed name depends on the player's language.
  const burnStates = new Map([
    [burn, [34, 11750]], [1205, [34, 11750]], [1314, [1, 11750]], [1326, [34, 11750]],
    [1407, [1, 11750]], [1501, [1, 12717]], [2489, [1, 6004112]],
    [2893, [1, 6014745]], [2894, [1, 6014746]], [2895, [1, 6014747]],
    [2896, [1, 6014748]], [2897, [1, 6014749]], [3551, [34, 11750]], [4836, [34, 11750]]
  ]);
  const accuracy = [3, 6, 12, 20, 30], blazeBonus = [3, 6, 10, 15, 30];
  const dotBonus = [10, 15, 25, 35, 50], infernoBonus = [8, 16, 25, 35, 45];

  function createOverlay(view) {
    const base = view.tables, texts = {...view.texts};
    const tables = {...base, buff: {...base.buff}, skill_Trick: {...base.skill_Trick}};
    for (const [id, [effect, nameID]] of burnStates) {
      const row = base.buff[id];
      if (row?.BuffID !== id || row.Type !== 1 || row.Effect !== effect || row.Name !== nameID)
        throw Error('原版燃烧状态已改变 ' + id);
    }
    if (base.buff[scald] || [scald, scald+1, scald+2].some(id => texts[id]) || base.buff[burn].diejia !== 3 ||
        base.skill[inferno].Iscloseatk !== 1 || base.feat[217501].MTargetType !== 5)
      throw Error('烈火刀法的灼烧、怒火燎原或烧伤编号已改变');
    texts[scald] = '烧伤';
    texts[scald+1] = '被烈火烧伤。';
    texts[scald+2] = '[5]的烧伤加重了。';
    tables.buff[scald] = {...base.buff[burn], BuffID:scald, Name:scald, Description:scald+1,
      diejiaDescription:scald+2, Effect:82, DataN:[0], DataM:[0], diejia:3, round:3, ReplaceLevel:0};
    // Native Spell.get can fill empty parameter arrays, including those of child spells.
    for (const [first,last] of [[11457,11508],[11562,11566]]) {
      for (let id=first; id<=last; id++) {
        const row = base.skill_Trick[id];
        tables.skill_Trick[id] = {...row, parameterN:row.parameterN.slice(), parameterM:row.parameterM.slice()};
      }
    }
    for (const [i, suffix] of grades.entries()) {
      const q = i + 1;
      function mantra(first, stage, fields, text) {
        const row = tables.skill_Trick[first + i];
        if (row.Trick_quality !== q || row.Trick_use_quality !== stage || row.Trick_use_skill[0] !== school)
          throw Error('烈火刀法口诀归属已改变 ' + row.ID);
        tables.skill_Trick[row.ID] = {...row, ...fields, localFireBlade:true};
        texts[row.Trick_skill_des] = text;
      }
      for (const id of [3382+i,3387+i]) {
        const row = base.buff[id];
        if (row.Effect !== 20 || row.DataN[0] !== (id < 3387 ? 39 : 7)) throw Error('火云漫天属性已改变');
        tables.buff[id] = {...row, DataM:[accuracy[i]]};
      }
      mantra(11457, 1, {}, `烈火刀法的命中、拆招各提高${accuracy[i]}点。`);
      mantra(11462, 2, {type:0, parameterN:[], parameterM:[]},
        `敌方回合结束时，其身上每层燃烧各有${3*q}%几率再添1层本门燃烧和1层【烧伤】。\r\n【烧伤】每层使气血和内力回复降低${3*q}%，持续3回合，最多叠加3层。`);
      const extra = Math.max(0, q-3);
      mantra(11467, 2, {}, `烈火焚天最终伤害提高${blazeBonus[i]}%` +
        (extra ? `，命中时额外附加${extra}层燃烧。` : '。'));
      const empower = base.skill_Trick[11472+i];
      if (empower.type !== 34 || empower.parameterN[0] !== burn || empower.parameterM[0] !== dotBonus[i])
        throw Error('烈火刀法的原燃烧增伤已改变');
      mantra(11472, 3, {add:empower.add.filter(id => ![11497,11498,11499].includes(id))},
        (q === 5 ? '本门燃烧不可驱散，最多叠加4层。' : '') +
        `本门燃烧伤害提高${dotBonus[i]}%。本门攻击命中时，有${7*q}%几率额外附加1层燃烧。\r\n攻击带有本门燃烧的目标时，命中提高${7*q}点，伤害提高${5*q}%，造成内伤的几率额外提高${4*q}个百分点。`);
      texts[empower.nameID] = '刀刀烈火-' + suffix;
      const bonus = tables.skill_Trick[11562+i];
      if (bonus.type !== 32 || bonus.skill[0] !== inferno || bonus.parameterN[0] !== burn)
        throw Error('怒火燎原的原伤害条件已改变');
      tables.skill_Trick[bonus.ID] = {...bonus, parameterM:[infernoBonus[i]]};
      mantra(11477, 3, {}, `新增绝招【怒火燎原】\r\n近战内力型群攻，伤害等级${q}。\r\n对带有本门燃烧的目标，最终伤害提高${infernoBonus[i]}%，` +
        (q < 5 ? `有${20*q}%几率` : '') + `额外造成1回合燃烧伤害。命中后附加1层燃烧。\r\n内力消耗${base.skill[inferno].Cost}\r\n冷却${base.skill[inferno].CD}回合`);
    }
    return {tables, texts};
  }

  function installCombat(req) {
    const H = req('CFMgr').localFiveSchoolCombat;
    if (H.fireBlade) return;
    H.fireBlade = true;
    const SF = req('StatusEffectFactory'), utils = req('BattleUtils');
    function grade(actor, first, stage) {
      if (actor?.attackSkillEquipped !== school) return 0;
      const owned = H.grasp(actor, school);
      if (!owned || owned.rare < stage) return 0;
      return Math.max(0, ...owned.slot.map(id => Number(id)-first+1).filter(q => q >= 1 && q <= 5));
    }
    function schoolBurn(target) {
      const s = H.getState(target, burn);
      return s && family.includes(s.pSkillID) && !s.markfordeletion() ? s : null;
    }
    function kindle(actor, target, skillID) {
      const next = SF.createStatusEffect(burn, actor, target, skillID);
      if (target.addStatusAtOnce(next)) utils.showStatusDes(next, target.battleSystem);
    }
    H.subscribe({
      hitRate(e) {
        if (family.includes(e.skillID) && H.rivals(e.actor,e.target) && schoolBurn(e.target)) e.add += 7 * grade(e.actor, 11472, 3);
      }
    });
    // Each successful damage packet has its own recipient, including secondary
    // targets and counters. Snapshot the old burn before any new hit effects.
    H.wrap(req('DataSkill').prototype, 'doDamageAndSE', function (original, args) {
      if (!family.includes(this.id) || this.owner.attackSkillEquipped !== school) return original.apply(this, args);
      const target = args[0], actor = this.owner;
      if (!H.rivals(actor,target) || target.isDead) return original.apply(this, args);
      const burning = schoolBurn(target), q = grade(actor, 11472, 3);
      const finale = this.id === inferno && grade(actor, 11477, 3);
      // Use the original injury-chance and final skill damage attributes.
      const Final = req('FinalBonus');
      let injury, damage;
      if (burning && q) {
        injury = new Final(4*q, 0);
        damage = new Final(5*q, 0);
        this.injuryProbabilityBonus.addFinalBonus(injury);
        this.skFinalDmgBonus.addFinalBonus(damage);
      }
      let result;
      try { result = original.apply(this, args); } finally {
        if (burning && q) {
          this.injuryProbabilityBonus.removeFinalBonus(injury);
          this.skFinalDmgBonus.removeFinalBonus(damage);
        }
      }
      if (target.isDead) return result;
      if (finale && burning && (finale === 5 || H.rand(actor)*100 < 20*finale)) burning.takeEffect();
      if (!target.isDead && finale) kindle(actor, target, this.id);
      if (!target.isDead && q && H.rand(actor)*100 < 7*q) kindle(actor, target, this.id);
      return result;
    });
    // Only a natural burn tick on the target's turn can seed more fire. Defer
    // additions until the native iterator finishes, even on the last tick.
    let turn = null;
    for (const effect of ['DOTEffectB','DamageOverTimeEffect']) H.wrap(req(effect).prototype, 'takeEffect', function (original, args) {
      if (turn?.burns.delete(this)) turn.ticks.push({burn:this,layers:this.numOverlap});
      return original.apply(this, args);
    });
    H.wrap(req('BattleEntity').prototype, 'updateTurn', function (original, args) {
      const bs=this.battleSystem;
      if (!bs || this.isDead) return original.apply(this,args);
      const rivals = bs.sqGroupA && bs.sqGroupB
        ? (bs.sqGroupA.getPlayer(this.battleID) ? bs.sqGroupB : bs.sqGroupA).getAllFighters()
        : [this.opponent];
      const holders = rivals.filter(a=>a&&!a.isDead).map(actor=>({actor,q:grade(actor,11462,2)})).filter(h=>h.q);
      if (!holders.length) return original.apply(this,args);
      const burns=new Set();
      for (let node=this.statusEffects.begin();node.data;node.next()) {
        if (burnStates.has(node.data.id) && !node.data.markfordeletion()) burns.add(node.data);
      }
      if (!burns.size) return original.apply(this,args);
      const previous = turn, pending = {burns,ticks:[]};
      let result;
      turn = pending;
      try { result = original.apply(this, args); } finally { turn = previous; }
      const q=Math.max(0,...holders.filter(h=>!h.actor.isDead).map(h=>h.q));
      if (!q) return result;
      const strongest=holders.filter(h=>h.q===q&&!h.actor.isDead);
      for (const tick of pending.ticks) {
        const caster=(strongest.find(h=>h.actor===tick.burn.caster)||strongest[0]).actor;
        for (let n=0;n<tick.layers && !this.isDead;n++) {
          if (H.rand(this)*100 >= 3*q) continue;
          kindle(caster,this,school);
          const prior=H.getState(this,scald), power=Math.max(q,prior?.localFivePower||0);
          const s=H.addState(this,scald,{caster,skillID:school,turns:3,power,
            stacks:Math.min(3,(prior?.numOverlap||0)+1),dataN:[3*power],dataM:[3*power]});
          if (s) {
            s.localGraspDescription = `每层降低气血、内力回复${3*power}%，最多3层。`;
            utils.showStatusDes(s,bs);
          }
        }
      }
      return result;
    });
  }
  return {createOverlay, installCombat, scald};
});
