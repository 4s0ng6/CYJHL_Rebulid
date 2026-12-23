const T = require('./config/tables.json');
const resources = {4001:35,4002:18,4003:34};
const {maximum} = require('../client/rules/player-resource-limits.js');
const balanceMaxima = {4001:maximum.coins,4002:maximum.experience,4003:maximum.potentials};
function canHold(id, balance) {
  return Number.isSafeInteger(balance) && balance <= (balanceMaxima[id] ?? Number.MAX_SAFE_INTEGER);
}
function count(role,id) {
  id=Number(id);
  if(id===1)return role.curGold||0;
  if(id===8888)return role.curYuanbao||0;
  if(resources[id]!==undefined)return role.baseValueAy[resources[id]];
  if(T.item[id]?.EquipType)return role.PlayerEquip[id]?.[0]===1?role.PlayerEquip[id][1]:0;
  return role.itemObj[id]||0;
}
function change(role,id,quantity) {
  id=Number(id);
  if(id===1)role.curGold=(role.curGold||0)+quantity;
  else if(id===8888)role.curYuanbao=(role.curYuanbao||0)+quantity;
  else if(resources[id]!==undefined)role.baseValueAy[resources[id]]+=quantity;
  else if(T.item[id]?.EquipType){
    role.PlayerEquip[id]||=[1,0,0];role.PlayerEquip[id][1]+=quantity;
    if(!role.PlayerEquip[id][1])delete role.PlayerEquip[id];
  }else{
    role.itemObj[id]=(role.itemObj[id]||0)+quantity;
    if(!role.itemObj[id])delete role.itemObj[id];
  }
}
function costs(pairs,multiplier=1) {
  const result={};
  for(const [id,n]of pairs)if(id&&n)result[id]=(result[id]||0)+Number(n)*multiplier;
  return result;
}
function canPay(role,totals) {
  return Object.entries(totals).every(([id,n])=>{
    const balance=count(role,id);
    return Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(balance)&&balance>=n;
  });
}
function pay(role,pairs,multiplier=1) {
  const totals=costs(pairs,multiplier);
  if(!canPay(role,totals))return false;
  for(const [id,n]of Object.entries(totals))change(role,id,-n);
  return true;
}
const parse = text => String(text||'0').split('|').map(s=>s.split(',').map(Number)).filter(([id,n])=>id>0&&n>0);
module.exports={count,change,costs,canPay,pay,parse,canHold};
