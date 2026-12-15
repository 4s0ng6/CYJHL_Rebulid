'use strict';

const {randomInt} = require('node:crypto');
const tables = require('./config/battle-config.json').tables;
const runtime = require('./battle-runtime.cjs');
const store = require('./store.cjs');
const realms = require('./realms.cjs');
const generated = new WeakMap();
const schoolSets = [], uniqueSets = [];
for (const row of Object.values(tables.robot)) {
  const skill = tables.skill[row.waigong];
  if (skill.uniqueskill === 1) uniqueSets.push(row);
  else if (skill.menpai.some(id => tables.skill_random[id])) schoolSets.push(row);
}

function hardLevel(role) {
  // SkillTable.minSkillLevel on hard uses skillEvaluation: the highest skill
  // outside the study category, irrespective of what the player has equipped.
  return Math.min(999, Math.max(1, ...Object.entries(role.skillMap)
    .filter(([id]) => tables.skill[id] && tables.skill[id].Type !== 1)
    .map(([, skill]) => skill[0])));
}

// TaskSystemMgr.newCircleKillEvil calls MadUtilsTS.createRandomNpcData(id,true).
// Its six secondary attributes exclude their primary-attribute conversion
// before scaling. initRivalEntity then applies the rolled NPC archetype.
function dailyData(entity, level, set, random = Math.random) {
  const mean = Math.round((entity.strength.finalValue + entity.shenfa.finalValue +
    entity.gengu.finalValue + entity.perception.finalValue) / 4);
  const type = 1 + Math.floor(random() * 7);
  const factor = level <= 60 ? .5 : level <= 99 ? .5 + .3 * random() :
    level <= 199 ? .5 + .5 * random() : .6 + .4 * random();
  const scaled = attr => (attr.finalValue - attr.getLv1Conversion()) * factor;
  return {
    AttributeType:type, exp:entity.exp, bili:1.4*mean, shenfa:mean, gengu:mean, wuxing:mean,
    HP:scaled(entity.hp), MP:scaled(entity.mp), Attack:scaled(entity.attack),
    Hit:scaled(entity.hitChance), Miss:scaled(entity.dodge), Defense:scaled(entity.defense),
    InterDamRes:entity.neishangResistance.finalValue * factor, BreakDef:entity.penetration.finalValue * factor,
    Weapon:set.arms, Equip:[], jineng:[set.waigong,level], qinggong:[set.qinggong,level],
    neigong:[set.neigong,level], fistSkill:[1,level],
  };
}

const baseSlots = {strength:7, shenfa:8, gengu:9, perception:10, hp:11, mp:12,
  hitChance:13, dodge:14, attack:15, defense:16, neishangResistance:26};
function matchBase(attr, target) {
  // Both native raw and final bonus layers scale the input. Solve for the
  // base with those layers attached, so subsequent combat buffs still work.
  const base = attr.baseValue, before = attr.calculateValue();
  attr.baseValue = base + 1;
  const gain = attr.calculateValue() - before;
  attr.baseValue = base + (target - before) / gain;
  return attr.baseValue;
}

function create(challenger, roomNumber, random = () => randomInt(0x100000000) / 0x100000000) {
  const level = hardLevel(challenger), sets = level > 300 ? uniqueSets : schoolSets;
  const set = sets[Math.floor(random() * sets.length)];
  const role = store.initialRole(), base = role.baseValueAy;
  role.roleID = Number.MAX_SAFE_INTEGER - roomNumber;
  role.serverID = realms.roleServer(challenger);
  base[0] = '';
  // The original table encodes male-only Shaolin sets as an empty sex array.
  base[3] = set.sex.length ? set.sex[Math.floor(random() * set.sex.length)] : 0;
  base[23] = tables.skill[set.waigong].menpai[0] || 0;
  base[18] = challenger.baseValueAy[18];
  role.WeapToSkill = {1:9,2:set.qinggong,3:set.neigong,4:1,5:2,6:3,7:4,8:5,9:6,
    [tables.skill[set.waigong].Type]:set.waigong};
  role.equipments[1] = set.arms;
  role.PlayerEquip[set.arms] = [1,1,0];
  const data = dailyData(runtime.player(challenger,{omitPartners:true}),level,set,random);
  const skills = require('./npc-skills.cjs')(data);
  for (const id of Object.keys(role.skillMap)) role.skillMap[id] = [level,0,level];
  for (const [id,lv] of Object.entries(skills)) role.skillMap[id] = [lv,0,lv];
  require('./cross-robot-appearance.cjs').apply(role,challenger);
  const target = runtime.npc(1189,data), player = runtime.player(role,{omitPartners:true});
  const extra = {};
  for (const [key,slot] of Object.entries(baseSlots)) {
    base[slot] = matchBase(player[key],target[key].finalValue);
    // Keep natural constitution for the character's face grade. The frozen
    // battle bases are installed after player age and cycle growth.
    if (slot >= 7 && slot <= 10) extra[key] = base[slot];
    if (key === 'hp' || key === 'mp') player[key].init();
  }
  base[27] = base[28] = target.hp.finalValue;
  base[29] = target.mp.finalValue;
  // The native player baseValueAy has no slots for these NPC attributes.
  extra.penetration = matchBase(player.penetration,target.penetration.finalValue);
  extra.parryCh = matchBase(player.parryCh,target.parryCh.finalValue);
  generated.set(role,{level,extra});
  return role;
}
function snapshot(role) {
  return {...runtime.snapshot(role),localCrossRobotBase:{...generated.get(role).extra}};
}
module.exports = {create,snapshot,level:role=>generated.get(role)?.level};
