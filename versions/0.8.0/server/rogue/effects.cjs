const B = require("../config/battle-config.json").tables;
const crypto = require("crypto");
// These two growth effects explicitly require winning multiple battles. Their
// status counter is recreated per battle, so keep only their win progress on
// the current exploration tier. Other op11/op14 rows retain buffIdNums' exact
// in-battle application-count semantics.
const cumulativeWinBuffs = new Set([2303, 2327]);
function sample(rows, n) {
  const a = rows.slice(),
    out = [];
  while (a.length && out.length < n)
    out.push(a.splice(crypto.randomInt(a.length), 1)[0]);
  return out;
}
function floor(run, n) {
  if (run.mapData.f === n) return;
  const choices =
    String(B.rogue_level[run.levelId].floorbuff)
      .split("|")
      [n - 1]?.split(",")
      .map(Number)
      .filter((id) => B.rogue_floorbuff[id]) || [];
  run.mapData.fbs = [];
  run.mapData.fbz = sample(choices, 3);
}
function elites(run, point, t, draw = () => crypto.randomInt(100)) {
  const chances =
    String(t.buff_rate)
      .split("|")
      .map((x) => x.split(",").map(Number))
      .find((x) => x[0] === run.levelId)
      ?.slice(1) || [];
  const eligible = Object.values(B.rogue_elite).filter(
    (e) => e.unlock.includes(run.levelId) && !t.disable.includes(e.ID),
  );
  const selected = [];
  for (const chance of chances) {
    if (draw() >= chance) continue;
    const pool = eligible.filter((e) => !selected.includes(e.ID));
    if (pool.length) selected.push(sample(pool, 1)[0].ID);
  }
  run.mapData.mded[point] = [selected, []];
  return selected;
}
function applyElites(a, b, ids) {
  for (const id of ids)
    for (const line of B.rogue_elite[id].sect.split("|")) {
      const [type, buff, count] = line.split(",").map(Number);
      if (type === 1) b.initBuffs.push(buff);
      else if (type === 2) a.initBuffs.push(buff);
      else if (type === 3) b.initBuffs.push([buff, count]);
    }
}
function upgrade(run, bs) {
  const changed = {},
    upgrades = [],
    growthWins = (run.role.treasureGrowthWins ||= {});
  for (const id of Object.keys(growthWins))
    if (!(run.role.treasure[id] > 0)) delete growthWins[id];
  for (const [id, count] of Object.entries({ ...run.role.treasure })) {
    if (count <= 0) continue;
    for (const line of B.rogue_item[id].buff.split("|")) {
      const [op, buff, required, next] = line.split(",").map(Number);
      if (![11, 14].includes(op) || !B.rogue_item[next]) continue;
      const seen = bs.entityA.buffIdNums[buff] || 0;
      const countsBattleWins = op === 11 && cumulativeWinBuffs.has(buff);
      if (countsBattleWins) {
        // Config descriptions for buffs 2303 and 2327 explicitly say to win
        // two/five battles; each original battle creates their status once.
        if (seen <= 0) continue;
        const wins = (growthWins[id] || 0) + 1;
        growthWins[id] = wins;
        if (wins < required) continue;
      } else if (seen < required) continue;
      delete run.role.treasure[id];
      delete growthWins[id];
      run.role.treasure[next] = (run.role.treasure[next] || 0) + count;
      changed[id] = 0;
      changed[next] = run.role.treasure[next];
      for (const acquired of [Number(id), next])
        if (!(run.role.acquiredTreasures ||= []).includes(acquired)) run.role.acquiredTreasures.push(acquired);
      upgrades.push({ from: Number(id), to: next, count });
      break;
    }
  }
  return { changed, upgrades };
}
module.exports = { floor, elites, applyElites, upgrade, sample };
