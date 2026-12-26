// Local exploration records use the original score tables and UI protocol.
const store = require("../store.cjs");
const honor = require("./honor.cjs");
const B = require("../config/battle-config.json").tables;
const {pointsPerCoin} = require("../../client/rules/rogue-silver.js");
const sky = require('./sky.cjs');
const season = () => require("./progression.cjs").season;
const {weeklyRogueEntries}=require('../../client/rules/compatibility.js');
const week = now => Math.floor((now + 8 * 3600000 - 4 * 86400000) / 604800000);
function quota(role, now = Date.now()) {
  const record = role.rogueWeek;
  if (record === undefined) return weeklyRogueEntries;
  if (!Number.isSafeInteger(record?.week) || !Number.isSafeInteger(record.used) || record.used < 0) return 0;
  return record.week === week(now) ? Math.max(0,weeklyRogueEntries-record.used) : weeklyRogueEntries;
}
function consume(role, now = Date.now()) {
  if (!quota(role,now)) return false;
  const current=week(now);
  if (role.rogueWeek?.week !== current) role.rogueWeek = {week:current, used:0};
  role.rogueWeek.used++;
  return true;
}
function clearedNodes(map) {
  const passed = new Set(map?.ps);
  // Traversed points are passable, but give no node or weekly battle score.
  for (const point of map?.walked||[]) passed.delete(point);
  const cleared = [];
  if (!passed.size) return cleared;
  for (const floor of Object.values(map.md)) for (const node of floor) {
    for (const [point,id] of Object.entries(node)) {
      if (passed.delete(Number(point)) && B.Rogue_trunk[id]) cleared.push(B.Rogue_trunk[id]);
    }
  }
  return cleared;
}
// Saved map scores already include the weekly bonus. Recover it from cleared
// nodes so old runs and a main route with a merged scroll get exactly one
// bonus per qualifying fight, independent of the difficulty and of purchases.
function nodeBonus(run,map) {
  return clearedNodes(map).reduce((sum,node)=>sum+sky.bonus(run,2,node.type),0);
}
function isTrial(node) {
  return node?.type===7001 && node.icon==='9';
}
function isStrongEnemy(node) {
  // 1001 also covers elite battles and the tutorial sparring match.
  // Only trials use icon 9 among the many event battles sharing type 7001.
  return [1001,6001,4001].includes(node?.type) || isTrial(node);
}
// Old saves did not record which trial option was chosen. Match each acquired
// reward at most once. Two trials can share a reward, so let a more constrained
// trial reassign an earlier match instead of depending on the map's key order.
function trialWins(trials,role) {
  const owned=new Set([...(role.acquiredTreasures||[]),
    ...Object.keys(role.treasure).filter(id=>role.treasure[id]>0).map(Number)]);
  const rewards=trials.map(node=>node.trigger.split('|')
    .map(option=>Number(/^13&6,(\d+)$/.exec(option)?.[1])).filter(id=>owned.has(id)));
  const assigned=new Map();
  function match(index,seen) {
    for (const id of rewards[index]) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (assigned.has(id) && !match(assigned.get(id),seen)) continue;
      assigned.set(id,index);
      return true;
    }
    return false;
  }
  for (const index of rewards.keys()) match(index,new Set());
  return assigned.size;
}
function legacyFights(run) {
  if (run.fightCountVersion!==undefined || !Number.isSafeInteger(run.fightCount) || run.fightCount<0) return;
  const main=run.isHide ? run.parentMapData : run.mapData;
  if (!main?.md || !Array.isArray(main.ps)) return;
  const nodes=clearedNodes(main);
  if (nodes.length+(main.walked?.length||0)!==main.ps.length) return;
  // Legacy counters included losses, merchants and side quests. A passed
  // trial could also be a refusal. Count it only with its reward as evidence.
  const won=nodes.filter(isStrongEnemy);
  const trials=won.filter(node=>node.type===7001);
  return Math.min(run.fightCount,won.length-trials.length+trialWins(trials,run.role));
}
function restoreFights(run) {
  const count=legacyFights(run);
  if (count===undefined) return false;
  run.fightCount=count;
  run.fightCountVersion=1;
  return true;
}
const fightCount=run=>legacyFights(run) ?? run.fightCount;
function evaluation(levelId,score,win,bossDefeat=false) {
  if (!win) return bossDefeat ? 4 : 5;
  const [low,high]=B.rogue_level[levelId].judge;
  // The original judge1, judge2 and judge3 textures read A, S and SSS.
  return score>=high ? 3 : score>=low ? 2 : 1;
}
function scoreParts(run,win=false) {
  const [routeRate, collectionRate] = B.rogue_level[run.levelId].level_score
    .split("|")
    .map(Number);
  const books = Object.entries(run.role.books).reduce(
    (n, [id, count]) => n + (B.rogue_book[id]?.score || 0) * count,
    0,
  );
  const treasures = Object.entries(run.role.treasure).reduce(
    (n, [id, count]) => n + (B.rogue_item[id]?.score || 0) * count,
    0,
  );
  let suits=0, suitWeekly=0;
  for (const suit of Object.values(B.rogue_suit)) {
    const members = Object.values(B.rogue_item).filter(
      (t) => t.suit === suit.id,
    );
    if (members.length && members.every(t=>run.role.treasure[t.id]>0)) suits+=suit.score;
    suitWeekly+=sky.suitBonus(run,suit,members);
  }
  const other=run.isHide ? run.parentMapData : run.hiddenMapData;
  // Only node bonuses are already in the map total. All fixed sky bonuses
  // (including the suit's) are added once after the two difficulty rates.
  const routeWeekly=nodeBonus(run,run.mapData)+nodeBonus(run,other);
  const route=run.mapData.s+(other?.s||0)-routeWeekly;
  const weekly=routeWeekly+suitWeekly;
  const {useCoins = 0} = run;
  if (!Number.isSafeInteger(useCoins) || useCoins < 0) throw Error('无量银两消费记录无效');
  // Floor the run's cumulative silver once. Keep fractional difficulty
  // points until the career multiplier has been applied to the whole score.
  const silverBase = BigInt(useCoins) * BigInt(Math.round(pointsPerCoin * 100)) / 100n;
  const collection = BigInt(books + treasures + suits) + silverBase;
  const collectionPercent = BigInt(Math.round(collectionRate * 100));
  const hundredths = BigInt(route) * BigInt(Math.round(routeRate * 100)) +
    collection * collectionPercent + BigInt(weekly) * 100n;
  const winRate=sky.winRate(run,win);
  return {route,books,treasures,suits,routeRate,collectionRate,weekly,winRate,
    silverBase:Number(silverBase),silverScore:Number(silverBase*collectionPercent)/100,
    total:Math.max(0,Number(hundredths * BigInt(Math.round(winRate*1000)) / 100000n))};
}
const score=(run,win)=>scoreParts(run,win).total;
// User-confirmed teaching-level score, converted to the unscaled route units.
function bossBaseScore(turn){
  const teachingRate=Number(B.rogue_level[1].level_score.split('|')[0]);
  return Math.max(0,3500-40*Math.max(0,turn-10))/teachingRate;
}
function save(role, run, endData) {
  const records = (role.rogueRecords ||= {
    season: season(),
    best: {},
    history: [],
  });
  if (records.season !== season()) {
    records.season = season();
    records.best = {};
  }
  const record = { ...endData, endedAt: Date.now(), startedAt: run.started };
  if(record.win && record.levelId>1)require('../spring-sword.cjs').record(role,'win',record.endedAt);
  const awards = honor.record(role,record);
  records.history.push(record);
  records.history = records.history.slice(-600);
  if (
    record.win &&
    (!records.best[record.levelId] ||
      record.score > records.best[record.levelId].score)
  )
    records.best[record.levelId] = record;
  records.last = record;
  return awards;
}
function reputation(role,now=Date.now()) {
  return honor.ledger(role,now).quarters[honor.calendar(now).quarter]?.score || 0;
}
function row(role, shared = false, now=Date.now()) {
  return {...require('../rank-appearance.cjs')(role,shared), reputation:reputation(role,now)};
}
const queries = new Set(['rgHonorRankData','rgGetHonorData','rgGetHonorRed']);
const claims = new Set(['rgHonorWeekReward','rgHonorLvReward','rgHonorRankReward']);
function rpc(method,p={}) {
  if (!queries.has(method) && !claims.has(method)) return null;
  const now = Date.now(), c = honor.calendar(now);
  // Settlement and eligibility are synchronous. No client-provided date or rank is trusted.
  const ranked = method==='rgHonorRankData' || method==='rgGetHonorRed' || method==='rgHonorRankReward';
  const complete = !ranked || honor.freeze(store,now);
  if (claims.has(method)) {
    let result;
    try { store.update(role=>{result=honor.claim(method,p,role,now);}); }
    catch (err) {
      if (!['无量奖励本期不可领取','无量奖励库存已满或无效'].includes(err.message)) throw err;
      return {eRet:0,message:err.message};
    }
    return result;
  }
  const role = store.get(), h = honor.open(role,now), view = honor.tierView(h);
  const rewardArr = honor.pendingAwards(h);
  if (method === 'rgGetHonorRed') return {eRet:1,isRed:Object.values(view.reward).includes(2) ||
    view.weekReward[view.rank]===2,isRankRed:rewardArr.length>0,isTalentUpLv:require('./progression.cjs').canUpgrade(role)};
  if (method === 'rgGetHonorData') return {eRet:1,curSeasonId:season(),endTime:c.monthEnd,
    localMonth:c.month,localWeek:c.week,reputation:h.month.score,...view};
  const rankData = (complete ? store.withGlobal(()=>require('../online-social.cjs').players()) : [])
    .filter(r=>reputation(r,now)>0).map(r=>row(r,true,now))
    .sort((a,b)=>b.reputation-a.reputation || a.roleId-b.roleId);
  let previous=-1,rank=0;
  for (const [index,entry] of rankData.entries()) {
    if (entry.reputation!==previous) rank=index+1;
    previous=entry.reputation;
    entry.rank=rank;
  }
  return {eRet:1,season:season(),endTime:c.quarterEnd,rankData:rankData.slice(0,100),
    myRank:rankData.find(r=>String(r.roleId)===String(role.roleID))?.rank || 0,
    myReputation:reputation(role,now),rewardCfg:B.rogue_rank,rewardArr,localRankIncomplete:!complete};
}
module.exports = { quota, consume, score, scoreParts, bossBaseScore, isTrial, isStrongEnemy, fightCount, restoreFights, evaluation, save, reputation, row, rpc };
