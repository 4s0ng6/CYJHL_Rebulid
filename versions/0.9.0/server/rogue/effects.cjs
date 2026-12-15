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
const emotions=require('../exploration/emotions.cjs');
function elites(run, point, t, draw) {
  const selected=emotions.draw(run.levelId,t,draw);
  run.mapData.mded[point] = [selected, []];
  return selected;
}
function applyElites(a, b, ids) {
  const {player,enemy}=emotions.buffs(ids);
  a.initBuffs.push(...player);
  b.initBuffs.push(...enemy);
}
const {growTreasures} = require('../exploration/treasure-content.cjs');
function upgrade(run,bs) { return growTreasures(run.role,bs); }
module.exports = { floor, elites, applyElites, upgrade, sample };
