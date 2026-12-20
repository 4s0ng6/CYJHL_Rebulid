'use strict';
const B=require('../config/battle-config.json').tables;
const {integer}=require('../consumable-quantity.cjs');
const season=()=>require('./progression.cjs').season;

// Replacements use the same season boundary as the paired old and new rows
// of rogue_item (433..438). Only substitute after the original route draw.
// A saved md already contains its chosen trunk and must not be redrawn.
function replacement(table,id,current) {
  const [rule,next]=table[id].replace.split('|');
  const [test,min]=rule.split(',').map(Number);
  return test===1 && current>=min ? table[next] : null;
}
function trunk(id,level,current=season()) {
  const next=replacement(B.Rogue_trunk,id,current);
  return next?.levelunlock.includes(level) ? next.id : id;
}
function startingTreasure(id,current=season()) {
  return replacement(B.rogue_item,id,current)?.id ?? id;
}
function book(row) {
  return row && (!row.season_unlock || row.season_unlock<=season());
}
// Six older branches name each allowed weapon. Their S6 replacements all
// give the same Effect 79 box instead. Keep armour and career variants out.
const boxes=new Map();
for (const row of Object.values(B.Rogue_trunk)) {
  if (row.replace==='0') continue;
  const next=B.Rogue_trunk[row.replace.split('|')[1]];
  const first=entry=>entry.trigger.split('|')[0].split('&').map(s=>s.split(',').map(Number))
    .find(([op])=>op===2);
  const old=first(row), reward=first(next);
  if (!reward || B.item[reward[1]]?.Effect!==79) continue;
  if (!old || B.item[old[1]]?.EquipType!==1 || old[2]!==1 || reward[2]!==1)
    throw Error('无量自选箱奖励变化 '+row.id);
  const list=boxes.get(reward[1])||[];
  list.push(old[1]);
  boxes.set(reward[1],list);
}
function isBox(id) {return boxes.has(integer(id));}
function box(method,p,run) {
  const id=integer(p.itemID), choices=boxes.get(id), role=run.role;
  const owned=role.itemObj[id];
  if (!choices || !Number.isSafeInteger(owned) || owned<1) return {eRet:0,message:'未持有这个无量武器箱'};
  if (method==='getUsedItemAward') return {eRet:1,itemID:id,awardObj:choices.slice(),
    awardStates:choices.map(item=>Number(role.PlayerEquip[item]?.[1]>0))};
  const claim=p.cData;
  if (method!=='rgChooseUsedItemAward' || !claim || typeof claim!=='object' || Array.isArray(claim) ||
      Object.keys(claim).length!==1) return {eRet:0,message:'请选择一件武器'};
  const [item]=Object.keys(claim).map(integer);
  if (!choices.includes(item) || claim[item]!==1) return {eRet:0,message:'该武器不在此箱内'};
  const reply={...require('./state.cjs').current(run),chooseID:id,cData:{[item]:1},note:{rogueCh:{}}};
  role.itemObj[id]--;
  require('./commerce.cjs').grant(run,1,item,1,reply);
  return reply;
}
module.exports={trunk,startingTreasure,book,isBox,box};
