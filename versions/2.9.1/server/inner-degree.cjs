'use strict';
const policy = require('./grasp-policy.cjs');
const progression = require('./progression.cjs');
const constants = require('./config/constants.json');
const degrees = require('./config/battle-config.json').tables.degree;

function fixed(role) {
  const value = role.realm ?? role.baseValueAy?.[49];
  return Number.isInteger(value) && Object.hasOwn(degrees,value) ? value : 0;
}

const {replaced} = require('./skill-growth.cjs');

// Server equivalent of RoleOtherInfo.getAllPotential. Keep the original order
// of operations: progress is added before deductions and rounded only once.
function potential(role) {
  const B = policy.tables(), learned = role.skillMap || {};
  let total = 0;
  for (const [id,row] of Object.entries(learned)) {
    const skill = B.skill[id];
    if (id === '8' || skill?.Type !== B.skill[8].Type || !row?.[0] || replaced(skill,B.skill,learned)) continue;
    const level = B.level_sever[row[0]];
    if (!level || !Number.isFinite(row[1] ?? 0)) throw Error('内功修炼进度无效');
    total = total + level.allpotential * skill.Coefficient + (row[1] ?? 0);
  }
  const point = role.veinObj?.[1]?.[4006];
  const dai = point > 0 ? B.acupoint[4006].effect[point] / 100 : 0;
  const [natural,blood] = progression.maxWisdom(role);
  const foster = progression.cycle(role)[7][3];
  const wisdom = Math.min(200,Math.floor((learned[9]?.[0] || 0)/10) + natural + (blood + foster));
  return Math.floor(total * (1 - dai - wisdom/constants[16]));
}

function natural(amount) {
  let level = 0;
  for (const row of Object.values(degrees))
    if (amount > row.exp && row.id > level) level = row.id;
  return level;
}

function view(role) {
  const assigned = fixed(role), amount = potential(role), earned = natural(amount);
  return {fixed:assigned,level:assigned || earned,earned,potential:amount,next:degrees[earned+1]?.exp ?? null};
}

function level(role) {
  // Expedition roles retain their own captured degree, independent of the world.
  return fixed(role) || (role.isRogueRole ? 0 : natural(potential(role)));
}

function projection(role) {
  return {realm:fixed(role) || null};
}

module.exports = {view,level,projection,natural};
