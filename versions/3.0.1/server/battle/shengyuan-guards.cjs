'use strict';
const B = require('../config/battle-config.json').tables;
const {originalRequire} = require('../original.cjs');
const {protector} = require('./group-protection.cjs');
const {maxPenetration,helpers} = require('../../client/rules/shengyuan-hell.js');
const encounter = require('./shengyuan-encounters.cjs');

// The native engine calculates the animation and HP loss separately, both
// before late-turn amplification. Limit only this fighter's 回马枪. Keep
// stricter native limits, counters and other skills intact.
function limitSpear(spear, {power,hpCap}) {
  for (const method of ['overlyingDmg','applyDamage']) {
    const original = spear[method];
    spear[method] = function (damage, target, ...args) {
      if (target === this.owner) return original.call(this,damage,target,...args);
      const group = this.owner.battleSystem?.groupContext;
      const victim = group ? protector(group,target) : target;
      const cap = Math.floor(Math.min(victim.hp.limit,target.hp.limit) * hpCap / 100);
      const limits = target.dmgHPLimitMap;
      const previous = limits.shengyuanSpear;
      limits.shengyuanSpear = cap * 100 / (target.hp.finalValue * Math.max(1,target.reduceDmgRd));
      try {
        return original.call(this,Math.min(damage * power / 100,cap),target,...args);
      } finally {
        if (previous === undefined) delete limits.shengyuanSpear;
        else limits.shengyuanSpear = previous;
      }
    };
  }
}

function endRound(group, items) {
  if (!group.shengyuanHell) return;
  if (group.npcID === 13066) return encounter.finishMechanism(group);
  if (group.npcID !== 13032) return;
  const ward = encounter.ward(group);
  if (!ward) return;
  const {key,entity:e} = ward, before = e.hp.remaining;
  e.heal(e.shengyuanRoundHeal,true);
  if (e.hp.remaining > before)
    items.push([6,{r:group.round-1,scene:[],dotInfos:[],eventInfos:[]},[],key,
      [e.hp.remaining,e.hp.limit,e.mp.remaining,e.sd.remaining]]);
}

function configure(actor, data) {
  const guard = data.shengyuanGuard;
  actor.shengyuanGuard = true;
  actor.shengyuanArts = guard.arts;
  if (guard.reduction) actor.finalDmgRd2.addRawBonus(new (originalRequire('RawBonus'))(guard.reduction));
  // Clamp after dynamic bonuses (including 专注之旗). Do not discard
  // modifiers: their expiry and debuff calculations still use the real ledger.
  const calculate = actor.penetration.calculateValue;
  actor.penetration.calculateValue = function (...args) {
    return Math.min(maxPenetration,calculate.apply(this,args));
  };
  // Preserve the original encounter moves explicitly retained by the AI.
  // Parent links are per entity, never written into a shared skill table.
  const outer = actor.getSkill(actor.attackSkillEquipped);
  const former = B.skill[guard.previousSchool].BigSkill;
  for (const id of actor.ais) {
    const skill = B.ai[id].data2;
    if (former.includes(skill) && !actor.getCurrentUltimateSkills().includes(skill))
      outer.addUltimateSkill(actor.getSkill(skill));
  }
  // initRivalEntity leaves the parsed slots on data. Install them on this
  // fighter as well, so native SpellGroups can replace and modify attacks.
  actor.skillGraspData = data.skillGraspData;
  actor.restEnableskillGrasp();
  for (const {school,moves} of guard.arts) {
    for (const id of moves) {
      if (!actor.getSkill(school)?.hasUltimateSkill(id) || actor.getSkill(id)?.mainSkillID !== school)
        throw Error('圣渊备用绝招与外功不匹配 ' + actor.npcID + '/' + school + '/' + id);
      actor.checkAdd2Cd(id);
    }
  }
  // The ascetic's inner art also grants a suicide, invulnerability and
  // a turn-limit wipe. Remove them from this instance's fallback pool.
  if (actor.npcID === 13050) {
    const inner = actor.getSkill(actor.neigongSkillID);
    for (const skill of [1498,1511,1538]) inner.ultimateSkills.delete(skill);
  }
  actor.updateUltimateSkills();
  if (guard.returnSpear) limitSpear(actor.getSkill(1154),guard.returnSpear);
  // Use entry max HP. Injuries lower the ceiling for healing, not its base.
  if (guard.roundHealBps)
    actor.shengyuanRoundHeal = Math.floor(actor.hp.finalValue * guard.roundHealBps / 10000);
  if (actor.npcID === 13017) {
    // 二龙戏珠 decrements the live status in place. The native cache is
    // refreshed only on addition/removal, so it still says 3 at 2 and 1.
    const layers = actor.getStNumLayers;
    actor.getStNumLayers = function (id) {
      if (id === 4217) return this.getStateByEffectID(id)?.numOverlap || 0;
      return layers.call(this,id);
    };
  }
}
function available(actor, skill) {
  // Native sealed becomes false if any move on this bar can bypass a seal.
  // Check the requested move itself (拈花一笑 only exempts 拈花指).
  return actor.getSkill(skill) && actor.getCurrentUltimateSkills().includes(skill) &&
    (!actor._sealed || actor.sealedSkillId[skill] || B.skill[skill].SpecialCast[0]) &&
    actor.isMpAvailable(skill) && actor.isUltimateSkillAvailable(skill);
}
// A secondary attack borrows one turn. Enable the real parent (and thus
// only its own SpellGroups) for the entire native cast, including counters.
// Keep one CD ledger. updateUltimateSkills would reapply entry CDs on
// every switch, including the opening delay on 惊鸿游龙.
function alternate(actor, school = actor.shengyuanArts[0].school, only) {
  const art = actor.shengyuanArts.find(a=>a.school===school);
  if (actor.unarmed || !art) return false;
  const {moves:pool,weapon:replacement} = art;
  const moves = only ? pool.filter(id=>id===only) : pool;
  if (!moves.some(id => !actor.getSkillCDLeft(id) && actor.isMpAvailable(id))) return false;
  const type = B.skill[school].Type, before = actor.getSkillBySkType(type);
  const fists = type === 4 && actor.skillTypeEquipped !== type;
  const primary = actor.ultimateSkills, unarmed = actor.fistUltimateSkills;
  let weapon;
  try {
    actor.setEquippedSkill(type,school);
    // Only 武痴头陀 puts down his staff. Use the native weapon type and
    // bonuses during a duel, even when the new skill uses a different slot.
    if (fists || replacement) weapon = actor.putOffEquipment(1);
    if (replacement) actor.putOnEquipment(new (originalRequire('Equipment'))({
      id:replacement,type:1,itemID:replacement,
    }),1);
    if (actor.attackSkillEquipped !== school) return false;
    actor.ultimateSkills = [...moves, ...actor.getSkill(actor.qingongSkillID).ultimateSkills.keys(),
      ...actor.getSkill(actor.neigongSkillID).ultimateSkills.keys()];
    if (type === 4) actor.fistUltimateSkills = actor.ultimateSkills;
    const next = moves.find(id => available(actor,id));
    if (!next) return false;
    actor.ultAttack(next);
    return true;
  } finally {
    if (replacement && actor.getEquipment(1)) actor.putOffEquipment(1);
    // A counter may have disarmed the borrowed weapon. Save the real staff
    // for the native disarm expiry instead of immediately rearming the NPC.
    if (weapon && actor.unarmed) actor._unarmedWeapon = weapon;
    else if (weapon) actor.putOnEquipment(weapon,1);
    if (before==null) delete actor.sType2SkillIDDic[type];
    else actor.setEquippedSkill(type,before);
    actor.ultimateSkills = primary;
    actor.fistUltimateSkills = unarmed;
  }
}
function allows(actor, group, row) {
  if (!actor.shengyuanGuard) return true;
  // One banner sustains only one burst at a time. Broken banners cannot
  // start a new burst, while an existing buff expires on its native timer.
  if (B.ai[row].data2 === 1761) return group.round >= 3 && !!encounter.flag(group) &&
    !Object.values(group.enemies).some(({entity:e})=>!e.isDead && e.hp.remaining>0 && e.hasEffectID(1564));
  // Avoid launching the column disarm alongside 金's opening combination.
  if (actor.npcID === 13023 && row === 691)
    return group.round >= (encounter.present(group,13022) ? 3 : 2);
  if (actor.npcID === 13050) {
    if (row === 103) return actor.hp.remaining * 2 > actor.hp.finalValue;
    if (row === 493) return !!actor.shengyuanChallenge?.until && actor.hp.remaining * 4 <= actor.hp.finalValue;
  }
  return true;
}
function walker(actor,group,cast) {
  const id = actor.npcID, angry = id >= 13064, dragon = id === 13020 || id === 13064;
  const partner = encounter.walkerPartner(id);
  const rage = dragon ? 291 : 304;
  if (!actor.aiCdDic[rage] && (!encounter.present(group,partner) || actor.hp.remaining <= .80 * actor.hp.finalValue)) {
    if (cast(1464)) {
      actor.aiCdDic[rage] = B.ai[rage].interval;
      return true;
    }
  }
  if (dragon) {
    if (group.round % 4 === (angry ? 1 : 2) && alternate(actor,1412,1414)) return true;
    return cast(2560) || cast(2561) || alternate(actor);
  }
  if (actor.defaultTarget?.getStNumLayers(1326) && cast(1688)) return true;
  if (group.round % 4 === (angry ? 2 : 3) && alternate(actor)) return true;
  return !available(actor,1802) && !available(actor,1801) && alternate(actor);
}
function ascetic(actor,group,cast) {
  const hp = actor.hp.remaining / actor.hp.finalValue;
  const mark = encounter.challenge(actor,group);
  if (!mark && hp <= .70 && !actor.aiCdDic[177] && cast(1464)) {
    actor.aiCdDic[177] = B.ai[177].interval;
    return true;
  }
  if (encounter.challengeMove(actor,group,cast)) return true;
  if (mark?.until) {
    const target = group.players[mark.id], type = target.skillTypeEquipped;
    const match = actor.shengyuanArts.find(({school})=>school!==1423 && B.skill[school].Type===type);
    if (match && alternate(actor,match.school,type===6?1886:undefined)) return true;
    // 拈花一笑 adds damage against higher defense. The claw dispels buffs.
    return (target.defense.finalValue >= 250 && alternate(actor,1423,1426)) || alternate(actor,1423);
  }
  // Limit 千斤坠 to these windows. After rage, leave the cooldown of
  // 三十击 open for his other schools instead of chaining area stuns.
  if ((group.round === 3 || group.round === 7) && alternate(actor,1017,1068)) return true;
  if (actor.aiCdDic[177] && cast(1414)) return true;
  if (hp <= .25 && actor.shengyuanChallenge?.until && cast(1415)) return true;
  if (group.round % 5 === 3 && alternate(actor,1423,1416)) return true;
  if (group.round >= 4 && hp > .50 && available(actor,1303)) return false;
  if (group.round % 5 === 1 && group.round > 1 && alternate(actor,1423,1426)) return true;
  return group.round >= 3 && !available(actor,1414) && !available(actor,1413) && alternate(actor);
}
function takeTurn(actor, group) {
  if (!actor.shengyuanGuard || actor.isFrozen || actor.forbidden) return false;
  const hp = actor.hp.remaining / actor.hp.finalValue;
  const round = group.round;
  const cast = id => {
    if (!id || !available(actor,id)) return false;
    actor.ultAttack(id);
    return true;
  };
  if (helpers.includes(actor.npcID))
    return encounter.support(actor,group,cast);
  let skill;
  switch (actor.npcID) {
    case 13017:
      // Leave the phase change and 坚毅 to their original AI rows.
      if (hp <= .30 || actor.hasEffectID(1603)) return false;
      if (actor.getStNumLayers(4217)) {
        // One action consumes one charge. The native trick adds the second hit.
        actor.normAttack();
        return true;
      }
      if (round >= 5 && (hp > .40 || !available(actor,2554)) && !actor.shengyuanScatter && alternate(actor)) {
        actor.shengyuanScatter = true;
        return true;
      }
      if (round <= 3 && available(actor,1256)) skill = 1256;
      else if (available(actor,2554)) skill = 2554;
      else if (round >= 6 && hp > .55 && alternate(actor)) return true;
      else if (hp > .55 || actor.aiCdDic[404]) skill = 1256;
      break;
    case 13018:
      return encounter.turns(actor,group) % 4 >= 2 && alternate(actor);
    case 13020:
    case 13064:
    case 13021:
    case 13065:
      return walker(actor,group,cast);
    case 13022:
      if (round === 1) skill = 1795; // 霸王卸甲 trades defense for attack.
      else if (round === 2 || round >= 4 && hp > .55 && !available(actor,1154)) return alternate(actor);
      break;
    case 13023:
      return round >= 3 && !available(actor,1619) && alternate(actor);
    case 13024:
      // Follow 夜叉探海 on the second turn. Without 金, open with the
      // native 血魔斩 rotation and save the cross cut for its downtime.
      if (round === 2 && encounter.present(group,13022) && alternate(actor,2083,2085)) return true;
      return round >= 2 && hp > .60 && !available(actor,1491) && alternate(actor);
    case 13025:
      if (round === 2) skill = 1798;
      else if (round >= 4 && round % 6 >= 4 && !actor.hasEffectID(1564)) return alternate(actor);
      break;
    case 13026:
      if (round === 2 && encounter.present(group,13024) && !encounter.present(group,13023) &&
          cast(1144)) return true;
      return round >= 3 && round % 5 >= 3 && alternate(actor);
    case 13033:
      if (round >= 2 && hp > .3) {
        if (available(actor,2740)) skill = 2740;
        else if (round >= 3 && round % 5 >= 3) return alternate(actor);
      }
      break;
    case 13032: {
      // The first live poison mark unlocks 龙戾九天. It still needs MP and CD.
      if (encounter.poisoned(group) || hp <= .5) skill = 2746;
      if (!skill || !available(actor,skill)) skill = 2744;
      if (round >= 2 && hp > .30 && !available(actor,skill)) return alternate(actor);
      break;
    }
    case 13050:
      return ascetic(actor,group,cast);
    case 13066:
      return encounter.mechanism(actor,group,cast,alternate);
    default: return false;
  }
  return cast(skill);
}
module.exports = {configure,takeTurn,allows,endRound};
