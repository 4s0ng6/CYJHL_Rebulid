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
// Operation 14 is an emotion transition. Ordinary growth (11) changes the
// inventory just as usual, but is not a reward for the native upgrade panel.
const emotionTargets=new Map();
for(const row of Object.values(B.rogue_item)) {
  for(const line of row.buff.split('|')) {
    const [op,,,next]=line.split(',').map(Number);
    if(op===14)emotionTargets.set(row.id,next);
  }
}
function upgrade(run,bs) {
  const growth=growTreasures(run.role,bs);
  const notices=growth.upgrades.filter(({from,to})=>emotionTargets.get(from)===to);
  if(notices.length)growth.rewardTreasure2=Object.fromEntries(notices.map(({from,to})=>[from,to]));
  return growth;
}
module.exports = { floor, elites, applyElites, upgrade, sample };
