const T = require('./config/tables.json');
const resources = {4001:35,4002:18,4003:34};
const {maximum} = require('../client/rules/compatibility.js');
const balanceMaxima = {4001:maximum.coins,4002:maximum.experience,4003:maximum.potentials};
function canHold(id, balance) {
  return Number.isSafeInteger(balance) && balance <= (balanceMaxima[id] ?? Number.MAX_SAFE_INTEGER);
}
// Read the stored balance for a transaction. The display helper below
// deliberately treats missing or invisible rows as empty.
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const natural=x=>Number.isSafeInteger(x) && x>=0;
class InventoryError extends Error {}
function balance(role,id) {
  id=Number(id);
  if (!Number.isSafeInteger(id)||id<=0) return NaN;
  if (id===1 || id===8888) {
    const key=id===1?'curGold':'curYuanbao';
    return Object.hasOwn(role,key)?role[key]:0;
  }
  if (resources[id]!==undefined) return Array.isArray(role.baseValueAy)?role.baseValueAy[resources[id]]:NaN;
  if (T.item[id]?.EquipType) {
    if (!record(role.PlayerEquip)) return NaN;
    if (!Object.hasOwn(role.PlayerEquip,id)) return 0;
    const row=role.PlayerEquip[id];
    return Array.isArray(row) && row[0]===1 ? row[1] : NaN;
  }
  if (!record(role.itemObj)) return NaN;
  return Object.hasOwn(role.itemObj,id)?role.itemObj[id]:0;
}
function canCredit(role,id,amount) {
  const held=balance(role,id);
  return natural(held) && Number.isSafeInteger(amount) && amount>0 && canHold(id,held+amount);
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
  const held=balance(role,id);
  if (!natural(held) || !Number.isSafeInteger(quantity) || !natural(held+quantity))
    throw new InventoryError('库存或余额无效，已保留原数据');
  if (!quantity) return;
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
    const held=balance(role,id);
    return natural(n)&&natural(held)&&held>=n && (!n || !T.item[id]?.EquipType ||
      require("./equipment-id.cjs").spendableStack(role,Number(id)));
  });
}
function pay(role,pairs,multiplier=1) {
  const totals=costs(pairs,multiplier);
  if(!canPay(role,totals))return false;
  for(const [id,n]of Object.entries(totals))change(role,id,-n);
  return true;
}
const parse = text => String(text||'0').split('|').map(s=>s.split(',').map(Number)).filter(([id,n])=>id>0&&n>0);
module.exports={count,balance,change,costs,canPay,pay,parse,canHold,canCredit,InventoryError};
