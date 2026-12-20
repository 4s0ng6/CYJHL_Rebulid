// Read original encounter and route content without loading either game's controllers.
const B = require('../effective-config.cjs').tables;
const native = require('../config/battle-config.json').tables;
const crypto = require('node:crypto');
const pick = (a) => a[crypto.randomInt(a.length)];
function pickTrunk(ids) {
  const rows=ids.map(id=>B.Rogue_trunk[id]).filter(t=>t?.weight>0);
  if(!rows.length) return pick(ids);
  let draw=crypto.randomInt(rows.reduce((sum,t)=>sum+t.weight,0));
  return rows.find(t=>(draw-=t.weight)<0).id;
}
const season = Math.max(
  ...Object.values(native.rogue_level).map((r) => r.season || 1),
  ...Object.values(native.rogue_talent).map((r) => r.unlock?.[0] || 1),
);
const careersByName = new Map();
for (const row of Object.values(B.rogue_career)) {
  const latest = Math.max(...row.season.filter(value => value <= season));
  if (latest > (careersByName.get(row.name)?.season ?? -Infinity))
    careersByName.set(row.name, {id:row.id, season:latest});
}
function careerOptions(candidates) {
  const names = candidates ? new Set(candidates.map(id => B.rogue_career[id].name)) : careersByName.keys();
  return Array.from(names, name => careersByName.get(name)?.id).filter(id => id !== undefined);
}
const rogueNpc = require('../../client/rules/rogue-npc.js');
function scaledNpc(id, run, adjust) {
  const n=structuredClone(native.npc[id]);
  if (run) for(const line of native.rogue_level[run.levelId].level_buff.split("|")) {
    const [type,value]=line.split(",").map(Number);
    adjust(n,type,value);
  }
  return n;
}
function npcData(id, run) {
  const n = scaledNpc(id,run,rogueNpc.adjust);
  if (run) rogueNpc.applyOffhand(n,native.item);
  return n;
}
// Endless has its own skill progression and uses column 12 for its guard curve.
function endlessNpcData(id, run) {
  return scaledNpc(id,run,(n,type,value)=>{
    const field={1:"HP",2:"MP",3:"Attack",4:"Hit",5:"Miss",12:"Defense"}[type];
    if(field)n[field]=Math.floor(n[field]*(1+value));
  });
}
// Keep legacy skills for prerequisites; equip the learned replacement.
function current(role,id){
  let next;
  while((next=B.skill[id].Replace)&&role.skillMap[next]?.[0]>0)id=next;
  return Number(id);
}
module.exports = {season,careerOptions,pick,pickTrunk,npcData,endlessNpcData,current};
