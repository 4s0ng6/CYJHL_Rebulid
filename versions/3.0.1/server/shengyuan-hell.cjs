'use strict';
const rule = require('../client/rules/shengyuan-hell.js');
const B = require('./config/battle-config.json').tables;
const evaluation = require('./martial-evaluation.cjs');

function qualified(role) {
  try {
    return !role.creationPending && rule.eligible(evaluation.level(role));
  } catch {
    // A damaged skill snapshot must never be interpreted as a free pass.
    return false;
  }
}
function sameMode(a, b) {
  return !!a?.shengyuanHell === !!b?.shengyuanHell;
}
function connected(peers, role) {
  return [...peers].some(p => p.shengyuanHell && p.copyType === rule.copyType &&
    p.roleID === role.roleID && (p.serverID || 1) === (role.serverID || 1) && !p.socket?.destroyed);
}
function canJoin(team, member, peers) {
  return !team.entered && connected(peers, member) && qualified(member);
}
function canOpen(team, read, peers) {
  for (const id of team.members) {
    if (!team.entered && id !== team.leader && !team.ready.has(id)) return false;
    const role = read(id);
    if (!qualified(role) || !connected(peers, role)) return false;
  }
  return true;
}

// Check the complete route, including direct map requests. The coast leads
// through the forest (40049) before rejoining the canyon path.
const routes = new Map([
  [rule.landing.map, []],
  [40049, [40049]], [40040, [40049]], [40046, [40049]],
  [40041, [40049,40041]], [40042, [40049,40042]],
  [40043, [40049,40042,40043]], [40044, [40049,40042,40043,40044]],
]);
function canVisit(team, map) {
  if (map === rule.lobby) return true;
  return !!team?.shengyuanHell && team.entered && team.copyType === rule.copyType &&
    !!routes.get(map)?.every(id => {
      const gate = B.checkpoint[id];
      return gate.npc.filter(key => team.gears.includes(key)).length >= gate.num;
    });
}
function naval(elite) {
  return elite?.map === rule.sea || elite?.NavalBattle === 1;
}
function canResume(team,map) {
  if (map===rule.lobby || map===rule.sea || B.dynamicmap[map]?.fuben!==rule.copyType) return false;
  return !team.shengyuanHell || canVisit(team,map);
}
function challengeError(team, npcID, scene) {
  const elite = B.elite_npc[npcID];
  if (!elite || elite.map !== scene || !canVisit(team, scene) ||
      B.dynamicmap[scene]?.fuben !== rule.copyType || !B.npc[npcID]?.fightarray.length)
    return '请在对应的圣渊关卡发起挑战';
  if (team.killed.includes(npcID) || ([13020,13064].includes(npcID) && team.gears.includes(13835)))
    return '本次副本已击败该目标';
  if (elite.appearstype === 1 && !Object.values(team.tianjiLocks || {}).some(
    lock => B.Tianjilockevent[lock.eventID]?.Count === npcID))
    return '请先触发对应的天机锁';
  if (elite.appearstype === 2 && team.fiveElements?.FiveLinesDiagramFinishedBossID !== npcID)
    return '请先通过五行阵';
  return '';
}
function npcData(id) {
  return rule.npcData(B.npc[id], B.level);
}
// Use the party member's uninjured dungeon limits, never a temporary form
// or a max-HP debuff still present in the final combat frame.
function restoreVictory(role) {
  const actor = require('./battle-runtime.cjs').player(role,{fuben:rule.copyType});
  role.baseValueAy[27] = role.baseValueAy[28] = actor.hp.finalValue;
  role.baseValueAy[29] = actor.mp.finalValue;
  return true;
}
module.exports = {rule, qualified, sameMode, canOpen, canJoin, canVisit, canResume, naval, challengeError, npcData, restoreVictory};
