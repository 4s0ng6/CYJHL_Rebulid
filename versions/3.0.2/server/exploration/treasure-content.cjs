const B = require('../config/battle-config.json').tables;
const items = require('../effective-config.cjs').tables.rogue_item;
// These two growth effects explicitly require winning multiple battles. Their
// status counter is recreated per battle, so keep only their win progress on
// the current exploration tier. Other op11/op14 rows retain buffIdNums' exact
// in-battle application-count semantics.
const cumulativeWinBuffs = new Set([2303, 2327]);
function gains(role) {
  const out = {};
  for (const id of Object.keys(role.treasure).filter(
    (id) => role.treasure[id] > 0,
  ))
    for (const line of items[id].buff.split("|")) {
      const [op, type, ...values] = line.split(",").map(Number);
      if (op === 9) out[type] = (out[type] || 0) + values[0];
      else if (op === 7) (out[7] ||= {})[type] = values[0];
      else if (op === 8) out[8] = [type, values];
    }
  return out;
}
function growTreasures(role, bs) {
  const changed = {},
    upgrades = [],
    growthWins = (role.treasureGrowthWins ||= {});
  for (const id of Object.keys(growthWins))
    if (!(role.treasure[id] > 0)) delete growthWins[id];
  for (const [id, count] of Object.entries(role.treasure)) {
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
      upgrades.push({ from: Number(id), to: next, count });
      break;
    }
  }
  // A and B may both grow in the same victory. Remove the original tiers
  // before adding their successors so A → B survives the original B → C.
  for (const {from} of upgrades) {
    delete role.treasure[from];
    delete growthWins[from];
    changed[from] = 0;
  }
  for (const {from,to,count} of upgrades) {
    role.treasure[to] = (role.treasure[to] || 0) + count;
    changed[to] = role.treasure[to];
    for (const id of [from,to])
      if (!(role.acquiredTreasures ||= []).includes(id)) role.acquiredTreasures.push(id);
  }
  return { changed, upgrades };
}
module.exports = {gains, growTreasures};
