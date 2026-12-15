const {randomInt} = require('node:crypto');
const {tables:B} = require('../config/battle-config.json');
const texts = require('../config/skills-extra.json').text;
const {pick, pickTrunk} = require('../exploration/config.cjs');
const rules = require('../../client/rules/endless-cycle.js');
const rewards = require('./rewards.cjs');
const events = require('./events.cjs');
const visits = require('./visits.cjs');
const emotions = require('../exploration/emotions.cjs');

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
// A boss and its original arena occupy the same index in these trunks.
// The dragon trunk (269) has its own multi-form encounter and is excluded.
const arenas = [3,255,263,273,274,275].flatMap((id,i) => {
  const trunk=B.Rogue_trunk[id];
  return trunk.npc.map((npcID,j)=>({trunk,npcID,sceneID:trunk.maps[j],wins:[0,2,5,8,8,8][i]}));
});
function boss(wins,lastBoss) {
  return pick(arenas.filter(row=>row.wins<=wins && row.npcID!==lastBoss));
}
const landscapes = Object.values(B.Rogue_trunk).filter(t=>t.type===1001 && t.weight>0 &&
  ['1','2'].includes(t.icon) && chestSilver(t)===firstSilver).map(t=>t.id);
const eliteScenes = Object.values(B.Rogue_trunk).filter(t=>t.type===1001 && t.weight>0 &&
  t.icon==='2' && t.buff_rate!=='0' && t.disable.includes(25)).map(t=>t.id);
function arenaOptions(kind,difficulty) {
  if (difficulty<=1) return entry.trunk;
  if (kind==='elite' && difficulty>=15) return eliteScenes.filter(id=>B.Rogue_trunk[id].levelunlock.includes(difficulty));
  const ids=landscapes.filter(id=>B.Rogue_trunk[id].icon===(kind==='elite'?'2':'1') &&
    B.Rogue_trunk[id].levelunlock.includes(difficulty));
  return ids.length ? ids : landscapes;
}
const trials = [252,253,254,266,267,268,270,271,272,276,277,278];
function eventOptions(level,role) {
  // Keep unlocked trials in circulation at the last difficulty. Do not
  // offer a challenge when every one of its unique prizes is exhausted.
  const available=role && trials.filter(id=>{
    const t=B.Rogue_trunk[id];
    return level>=t.levelunlock[0] && t.trigger.split('|').some(s=>rewards.canGrantTreasure(role,Number(s.split(',')[1])));
  });
  return available?.length && randomInt(3)===0 ? available : eventPools[level].event;
}
const pass = run => { run.phase = 'cleared'; };
function nextBoss(floor) { return floor + randomInt(rules.bossGap[0], rules.bossGap[1] + 1); }
const encounter = run => { run.phase = 'encounter'; };

// A kind owns its source trunks, route weight, node interaction and post-battle
// transition. All kinds use the same original trunk -> map projection.
const guard = {
  trunks:(level,run,kind)=>arenaOptions(kind,level), enter:encounter,
  win:(run,trunk) => openChests(run,1,chestSilver(trunk)),
};
const kinds = {
  fight:{...guard, weight:2, name:'普通战斗', routeName:'战斗', iconTrunk:1, npc:() => pick(pick(guardPools.fight)),
    win:(run,trunk,random) => random() < 0.5 ? guard.win(run,trunk) : pass(run)},
  elite:{...guard, weight:1, name:'精英战斗', routeName:'精英', iconTrunk:2, npc:() => pick(pick(guardPools.elite))},
  boss:{
    weight:0, name:'首领', routeName:'首领', npc:() => pick(rules.bosses.slice(0,2)), enter:encounter,
    win(run,trunk,random,node) {
      run.lastBossID=node.npcID;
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
    weight:1, routeName:'事件', trunks:(level,run)=>eventOptions(level,run?.role),
    enter(run) { run.phase = 'event'; },
    win(run,trunk) {
      events.resolve(run,trunk,run.eventChoice);
      return run.notice;
    },
  },
};
const ordinaryKinds = Object.entries(kinds).flatMap(([kind,spec]) => Array(spec.weight).fill(kind));
// The next row is committed in preview before this boss has been beaten.
function visitAfterBoss(run,floor) {
  if (floor<=40 || floor!==run.bossFloor+1 || !(run.bosses>=2)) return;
  const level=rules.difficulty(run.bosses+1);
  const stop=visits.list[(run.bosses-2)%visits.list.length];
  return stop.trunks.find(id=>B.Rogue_trunk[id].levelunlock.includes(level));
}
function create(floor, slot, kind, difficulty, run, avoid=[],visit) {
  const spec = kinds[kind];
  const arena = kind==='boss' ? boss(run?.bosses || 0,run?.lastBossID) : null;
  const trunk = arena?.trunk || B.Rogue_trunk[visit || pickTrunk(spec.trunks(difficulty,run,kind))];
  const npcID = arena?.npcID ?? (spec.npc ? spec.npc() : pick(trunk.npc));
  const npcName = nativeName(npcID);
  const fresh=trunk.maps.filter(id=>!avoid.some(n=>n.sceneID===id));
  const node={id:floor+'-'+(slot+1), kind, name:visit ? visits.byTrunk(visit).name : spec.name || texts[trunk.name], trunkID:trunk.id,
    sceneID:arena?.sceneID ?? pick(fresh.length?fresh:trunk.maps), npcID, npcName, next:[]};
  if (difficulty>=15 && (kind==='fight' || kind==='elite')) node.emotions=emotions.draw(difficulty,trunk);
  return node;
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
  return !!trunk && (!Object.hasOwn(node,'sceneID') || trunk.maps.includes(node.sceneID)) &&
    (node.emotions===undefined || (['fight','elite'].includes(node.kind) && Array.isArray(node.emotions) &&
      new Set(node.emotions).size===node.emotions.length && node.emotions.every(id=>Number.isInteger(id) &&
        B.rogue_elite[id]?.icon.startsWith('emotion') && !trunk.disable.includes(id))));
}
function project(node, reachable) {
  const {id,kind,name,trunkID,npcID,npcName,next} = node;
  const trunk = B.Rogue_trunk[trunkID];
  // Released 2.7.0 runs saved the trunk only. Its first configured map is
  // stable across reads, retries and restarts, even before the next write.
  const sceneID = node.sceneID ?? trunk.maps[0];
  const icon = B.Rogue_trunk[kinds[kind].iconTrunk || trunkID].icon;
  const routeName=kind==='event' && visits.byTrunk(trunkID) ? visits.byTrunk(trunkID).routeName :
    kind==='event' && trials.includes(trunkID) ? '试炼' :
    kind==='event' && trunk.trigger==='12' ? '休整' : kinds[kind].routeName || name;
  return {id,kind,name,routeName,trunkID,sceneID,npcID,npcName,next,reachable,icon,
    ...(node.emotions?.length && {emotions:node.emotions.map(id=>texts[B.rogue_elite[id].name])})};
}
function enter(run, node) { kinds[node.kind].enter(run); }
function win(run, node, random = () => randomInt(1e9) / 1e9) {
  const drops = rewards.guardDrops(run,firstSilver,random,node.kind);
  const branchNotice = kinds[node.kind].win(run,B.Rogue_trunk[node.trunkID],random,node);
  if (branchNotice) drops.branchNotice = [drops.branchNotice,branchNotice].filter(Boolean).join('，');
  return drops;
}
module.exports = {create, valid, project, enter, win, retiredGuard, legacyGuards, updateGuard,
  nextBoss, visitAfterBoss, ordinaryKinds, teachingNPCs, firstChest, guardPools, eventPools, trials, landscapes, eliteScenes, arenas};
