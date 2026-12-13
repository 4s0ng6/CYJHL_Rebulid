const {randomInt} = require('node:crypto');
const {tables:B} = require('../config/battle-config.json');
const texts = require('../config/skills-extra.json').text;
const {pick, pickTrunk} = require('../exploration/config.cjs');
const rules = require('../../client/rules/endless-cycle.js');
const rewards = require('./rewards.cjs');
const events = require('./events.cjs');

const unique = array => [...new Set(array)];
const teaching = B.rogue_level[1];
const points = Object.values(B.rogue_point);
const entry = points.find(p => teaching.map.includes(p.group) && p.floor === 1 && !p.unlock.length);
const teachingNPCs = unique(entry.trunk.flatMap(id => B.Rogue_trunk[id].npc));
const firstChest = B.Rogue_trunk[entry.trunk[0]];
const eventPools = Object.fromEntries(Object.values(B.rogue_level).map(level => {
  const candidates = unique(points.filter(p => level.map.includes(p.group)).flatMap(p => p.trunk))
    .map(id => B.Rogue_trunk[id]).filter(t => t.type === 7001 && t.weight > 0 && t.levelunlock.includes(level.id));
  const boxes = candidates.filter(t => t.trigger === '7' || t.trigger === '9');
  return [level.id, {chest:boxes.map(t => t.id), event:candidates.filter(t => !boxes.includes(t)).map(t => t.id)}];
}));
const families = new Set(Object.values(B.rogue_level).filter(l => l.season === 1).flatMap(l => l.map));
const terminals = points.filter(p => families.has(p.group) &&
  !points.some(q => q.group === p.group && q.floor === p.floor && q.unlock.includes(p.id)));
const allowGuard = id => B.npc[id].NpcName !== 1500236; // 斧头帮老大 has two original NPC rows.
const nativeName = id => texts[B.npc[id].NpcName];
function rogueGuards(min, max) {
  return unique(terminals.filter(p => p.floor >= min && p.floor <= max).flatMap(p => p.trunk)
    .map(id => B.Rogue_trunk[id]).filter(t => [1001,4001].includes(t.type)).flatMap(t => t.npc).filter(allowGuard));
}
function towerGuards(min, max) {
  return unique(Object.values(B.lh_level).filter(l => l.floor >= min && l.floor <= max && l.floor % 5 && l.type === 1)
    .flatMap(l => l.monster).filter(allowGuard));
}
const guardPools = {
  fight: [towerGuards(1,20), towerGuards(21,50), rogueGuards(1,3)],
  elite: [towerGuards(51,70), rogueGuards(4,5)],
};

function openChests(run, number, silver = 0, yuanbao = 0) {
  require('./paths.cjs').register(run.role);
  const regular={reserved:new Set(),bosses:run.bosses};
  const reserved = {...run.role, acquiredTreasures:[...(run.role.acquiredTreasures || [])]};
  run.phase = 'reward';
  run.chestBonus = {silver,yuanbao};
  run.chests = [];
  for (let i = 0; i < number; i++) {
    const page = rewards.chest(reserved, firstChest, undefined, [], run.floor,number === 2 && i === 0,regular);
    if (!page.length) throw Error('无尽宝箱缺少可用奖励');
    run.chests.push(page);
    for (const item of page) if (item.kind === 'treasure' && item.id !== rewards.forgeID) reserved.acquiredTreasures.push(item.id);
  }
}
function chestSilver(trunk) {
  return trunk.reward.split('|').map(row => row.split(',').map(Number))
    .find(([id,,chance]) => id === 4001 && chance === 100)?.[1] || 0;
}
const firstSilver = chestSilver(firstChest);
const pass = run => { run.phase = 'cleared'; };
function nextBoss(floor) { return floor + randomInt(rules.bossGap[0], rules.bossGap[1] + 1); }
const encounter = run => { run.phase = 'encounter'; };

// A kind owns its source trunks, route weight, node interaction and post-battle
// transition. All kinds use the same original trunk -> map projection.
const guard = {
  trunks:() => entry.trunk, enter:encounter,
  win:(run,trunk) => openChests(run,1,chestSilver(trunk)),
};
const kinds = {
  fight:{...guard, weight:2, name:'普通战斗', routeName:'战斗', iconTrunk:1, npc:() => pick(pick(guardPools.fight)),
    win:(run,trunk,random) => random() < 0.5 ? guard.win(run,trunk) : pass(run)},
  elite:{...guard, weight:1, name:'精英战斗', routeName:'精英', iconTrunk:2, npc:() => pick(pick(guardPools.elite))},
  boss:{
    weight:0, name:'首领', routeName:'首领', trunks:() => [3], npc:() => pick(rules.bosses), enter:encounter,
    win(run,trunk) {
      run.bosses++;
      run.bossFloor = nextBoss(run.floor);
      openChests(run,2,chestSilver(trunk),1);
    },
  },
  shop:{
    weight:1, routeName:'补给', trunks:() => [4],
    enter(run) { run.offers = require('./market.cjs').stock(run); run.phase = 'shop'; },
  },
  chest:{weight:1, name:'宝箱', routeName:'奖励', trunks:level => eventPools[level].chest, enter:run => openChests(run,1)},
  event:{
    weight:1, routeName:'事件', trunks:level => eventPools[level].event,
    enter(run) { run.phase = 'event'; },
    win(run,trunk) {
      events.resolve(run,trunk,run.eventChoice);
      return run.notice;
    },
  },
};
const ordinaryKinds = Object.entries(kinds).flatMap(([kind,spec]) => Array(spec.weight).fill(kind));
function create(floor, slot, kind, difficulty) {
  const spec = kinds[kind];
  const trunk = B.Rogue_trunk[pickTrunk(spec.trunks(difficulty))];
  const npcID = spec.npc ? spec.npc() : pick(trunk.npc);
  const npcName = nativeName(npcID);
  return {id:floor+'-'+(slot+1), kind, name:spec.name || texts[trunk.name], trunkID:trunk.id,
    sceneID:pick(trunk.maps), npcID, npcName, next:[]};
}
function retiredGuard(node) {
  return Boolean(node && ['fight','elite','boss'].includes(node.kind) && !allowGuard(node.npcID));
}
function legacyGuards(data) {
  const r = data.run;
  return [data.lastResult,r?.lastBattle,r?.battle,r?.battle?.view,...(r?.nodes || []),
    ...(r?.preview || []),...(r?.afterPreview || []),...(r?.thirdPreview || [])]
    .filter(row => row && (row.npcName === '龙城飞将' || retiredGuard(row)));
}
function updateGuard(row) {
  if (retiredGuard(row)) row.npcID = kinds[row.kind].npc();
  row.npcName = nativeName(row.npcID || 16084);
}
function valid(node) {
  if (!node || typeof node.id !== 'string' || !Object.hasOwn(kinds,node.kind) || !B.npc[node.npcID] || !Array.isArray(node.next)) return false;
  const trunk = B.Rogue_trunk[node.trunkID];
  return !!trunk && (!Object.hasOwn(node,'sceneID') || trunk.maps.includes(node.sceneID));
}
function project(node, reachable) {
  const {id,kind,name,trunkID,npcID,npcName,next} = node;
  const trunk = B.Rogue_trunk[trunkID];
  // Released 2.7.0 runs saved the trunk only. Its first configured map is
  // stable across reads, retries and restarts, even before the next write.
  const sceneID = node.sceneID ?? trunk.maps[0];
  const icon = B.Rogue_trunk[kinds[kind].iconTrunk || trunkID].icon;
  return {id,kind,name,routeName:kinds[kind].routeName || name,trunkID,sceneID,npcID,npcName,next,reachable,icon};
}
function enter(run, node) { kinds[node.kind].enter(run); }
function win(run, node, random = () => randomInt(1e9) / 1e9) {
  const drops = rewards.guardDrops(run,firstSilver,random,node.kind);
  const branchNotice = kinds[node.kind].win(run,B.Rogue_trunk[node.trunkID],random);
  if (branchNotice) drops.branchNotice = branchNotice;
  return drops;
}
module.exports = {create, valid, project, enter, win, retiredGuard, legacyGuards, updateGuard,
  nextBoss, ordinaryKinds, teachingNPCs, firstChest, guardPools, eventPools};
