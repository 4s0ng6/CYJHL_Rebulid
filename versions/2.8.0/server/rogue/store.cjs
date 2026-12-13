const B = require("../config/battle-config.json").tables;
const crypto = require("crypto");
const sky = require('./sky.cjs');
function price(row, floor) {
  return row.price[Math.min(Math.max(0, floor - 1), row.price.length - 1)];
}
function refresh(run, gold = false) {
  const { td, f } = run.mapData;
  const previous = td.ed;
  if (gold) {
    const seen = new Set();
    td.gb = Object.fromEntries(
      Object.values(B.rogue_store)
        .filter(
          (r) => r.type === 3 && (!r.lvunlock || r.lvunlock <= run.levelId),
        )
        .filter((r) => r.item[0] !== 2 || (require('./eligibility.cjs').trialTreasure(run,B.rogue_item[r.item[1]]) && !(run.role.treasure[r.item[1]] > 0) && !(run.role.acquiredTreasures || []).includes(r.item[1])))
        .sort(() => crypto.randomInt(3) - 1)
        .filter(r => r.item[0] !== 2 || (!seen.has(r.item[1]) && seen.add(r.item[1])))
        .slice(0, 6)
        .map((r) => [r.id, 0]),
    );
    return;
  }
  const eligible = Object.values(B.rogue_store).filter(
    (r) =>
      r.type === 1 &&
      r.stage.includes(f) &&
      r.rate > 0 &&
      (r.item[0]!==3 || require('./skills.cjs').canLearn(run.role,B.rogue_book[r.item[1]])) &&
      (r.item[0] !== 2 || (require('./eligibility.cjs').trialTreasure(run,B.rogue_item[r.item[1]]) && !(run.role.treasure[r.item[1]] > 0) && !(run.role.acquiredTreasures || []).includes(r.item[1]))) &&
      (!r.lvunlock || r.lvunlock <= run.levelId),
  );
  td.ed = {};
  const weight = row => row.item[0]===3
    ? sky.bookWeight(run.rgTXId,B.rogue_book[row.item[1]],row.rate) : row.rate;
  while (eligible.length && Object.keys(td.ed).length < 6) {
    let draw = crypto.randomInt(eligible.reduce((sum, r) => sum + weight(r), 0));
    const i = eligible.findIndex((r) => (draw -= weight(r)) < 0),
      row = eligible.splice(i, 1)[0];
    td.ed[row.id] = [
      require("./commerce.cjs").adjustedAmount(run.role, price(row, f), 1),
      0,
    ];
    if (row.item[0] === 2 || row.item[0] === 3)
      for (let j = eligible.length - 1; j >= 0; j--)
        if (eligible[j].item[0] === row.item[0] && eligible[j].item[1] === row.item[1]) eligible.splice(j, 1);
  }
  for (const row of Object.values(B.rogue_store).filter(
    (r) => [4, 5].includes(r.type) && r.stage.includes(f),
  ))
    td.ed[row.id] = [price(row, f), previous[row.id]?.[1] || 0];
}
module.exports = { refresh, price };
