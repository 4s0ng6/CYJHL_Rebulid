// Local exploration records use the original score tables and UI protocol.
const store = require("../store.cjs");
const B = require("../config/battle-config.json").tables;
const season = () => require("./progression.cjs").season;
const week = () =>
  Math.floor((Date.now() + 8 * 3600000 - 4 * 86400000) / 604800000);
function quota(role) {
  const used = role.rogueWeek?.week === week() ? role.rogueWeek.used : 0;
  return Math.max(0, 600 - used);
}
function consume(role) {
  if (!quota(role)) return false;
  if (role.rogueWeek?.week !== week())
    role.rogueWeek = { week: week(), used: 0 };
  role.rogueWeek.used++;
  return true;
}
function scoreParts(run) {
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
  const suits = Object.values(B.rogue_suit).reduce((n, suit) => {
    const members = Object.values(B.rogue_item).filter(
      (t) => t.suit === suit.id,
    );
    const full = members.length>0 && members.every(t=>run.role.treasure[t.id]>0);
    return n + (full?suit.score:0);
  }, 0);
  const route=run.mapData.s+(run.isHide?run.parentMapData.s:run.hiddenMapData?.s||0);
  return {route,books,treasures,suits,routeRate,collectionRate,
    total:Math.max(0,Math.floor(route*routeRate+(books+treasures+suits)*collectionRate))};
}
const score=run=>scoreParts(run).total;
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
  records.history.push(record);
  records.history = records.history.slice(-600);
  if (
    record.win &&
    (!records.best[record.levelId] ||
      record.score > records.best[record.levelId].score)
  )
    records.best[record.levelId] = record;
  records.last = record;
}
function reputation(role) {
  return role.rogueRecords?.season === season()
    ? Math.max(0, ...Object.values(role.rogueRecords.best).map((r) => r.score))
    : 0;
}
function row(role, shared = false) {
  const b = role.baseValueAy;
  const item = (slot) => {
    const uid = role.equipments[slot],
      r = role.PlayerEquip[uid];
    return (
      role.inheritObj?.[uid]?.[0] || (r?.[0] === 2 ? r[1] : Number(uid)) || 0
    );
  };
  return {
    roleId: role.roleID,
    localDisplayAge:require('../battle-runtime.cjs').player(role).getDisplayAge(),
    roleName: shared ? require('../realms.cjs').roleLabel(role) : b[1],
    ...require('../realms.cjs').roleInfo(role),
    reputation: reputation(role),
    roleSex: b[3],
    roleSchool: b[23],
    roleHead: B.item[item(8)]?.equip || 0,
    roleBody: B.item[item(9)]?.equip || 0,
    roleWeapon: item(1),
    roleSkillLevel: Math.max(
      1,
      ...Object.values(role.skillMap).map((v) => v[0]),
    ),
    totalGameTime: b[36],
    youngTimes: require('../age-consumables.cjs').value(role),
    numDeaths: b[41] || 0,
    appearBase: b[21],
    baseGengu: b[39],
    numStuffed: (b[42] || 0) + 10000,
    hanYuGongAge: 0,
    titivateObj: role.titivateObj || {},
    roleTitle: role.equipTitle || 0,
  };
}
function rpc(method) {
  if (!["rgHonorRankData", "rgGetHonorData", "rgGetHonorRed"].includes(method))
    return null;
  const role = store.get(),
    rankData = store.withGlobal(()=>require('../online-social.cjs').players())
      .filter((r) => reputation(r) > 0)
      .map(role=>row(role,true))
      .sort((a, b) => b.reputation - a.reputation || a.roleId - b.roleId);
  let rank = 0,
    last = -1;
  for (let i = 0; i < rankData.length; i++) {
    if (rankData[i].reputation !== last) rank = i + 1;
    last = rankData[i].reputation;
    rankData[i].rank = rank;
  }
  const myRank =
    rankData.find((r) => String(r.roleId) === String(role.roleID))?.rank || 0;
  const endTime = ((week() + 1) * 604800 + 4 * 86400 - 8 * 3600) * 1000;
  if (method === "rgHonorRankData")
    return {
      eRet: 1,
      season: season(),
      endTime,
      rankData: rankData.slice(0, 100),
      myRank,
      myReputation: reputation(role),
      rewardCfg: B.rogue_rank,
      rewardArr: [],
    };
  if (method === "rgGetHonorRed") return { eRet: 1, isRed: false };
  return {
    eRet: 1,
    curSeasonId: season(),
    endTime,
    reputation: reputation(role),
    reward: Object.fromEntries(
      Object.values(B.rogue_reputation)
        .filter((r) => r.season === season())
        .map((r) => [r.id, 0]),
    ),
    weekReward: {},
  };
}
module.exports = { quota, consume, score, scoreParts, bossBaseScore, save, reputation, row, rpc };
