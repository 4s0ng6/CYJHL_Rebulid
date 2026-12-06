const B = require("../config/battle-config.json").tables;
const crypto = require("crypto");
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
const {growTreasures} = require('../exploration/treasure-content.cjs');
function upgrade(run,bs) { return growTreasures(run.role,bs); }
module.exports = { floor, elites, applyElites, upgrade, sample };
