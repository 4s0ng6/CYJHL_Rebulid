'use strict';
const crypto = require('node:crypto');
const {rogue_gather:rows}=require('../config/battle-config.json').tables;
const tables = new Map();
for (const row of Object.values(rows)) {
  const entries=row.drop.split('|').map(line=>line.split(',').map(Number));
  const total=entries.reduce((sum,entry)=>sum+entry[3],0);
  tables.set(row.id,{entries,total,floors:row.floor});
}

// gt is the number of pickups. The original map supplies 4..6 possible
// positions; RogueMgr randomly shows gt of them. The table only specifies
// per-pickup weights, not the distribution of gt or the floor's variants.
function place(run,node) {
  const {td,f}=run.mapData;
  if (run.isHide || node.type===4001) return;
  const choices=Object.values(rows).filter(row=>row.floor.includes(f));
  if (!choices.length) return;
  td.gt=1+crypto.randomInt(3);
  td.gatherKey=crypto.randomUUID();
  td.gatherTable=choices[crypto.randomInt(choices.length)].id;
}
function draw(table,random=n=>crypto.randomInt(n)) {
  const {entries,total}=tables.get(table);
  let position=random(total);
  return entries.find(([, , ,weight])=>(position-=weight)<0);
}
function valid(run,params) {
  const {td,f}=run.mapData;
  return !run.isHide && require('./state.cjs').trunk(run)?.type!==4001 &&
    Number.isSafeInteger(td.gt) && td.gt>0 && tables.get(td.gatherTable)?.floors.includes(f) &&
    typeof td.gatherKey==='string' && td.gatherKey===params.localGatherKey &&
    Number.isSafeInteger(params.localGatherID) && params.localGatherID>=0 && params.localGatherID<6;
}
module.exports={place,draw,valid};
