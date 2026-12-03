const store = require('./store.cjs');
const T = require('./config/tables.json');
const inv = require('./gameplay-inventory.cjs');
const getEquip = (role,id) => require('./systems.cjs').getEquip(role,id);
const hasGems = eq => eq.row[0]===2 && Array.isArray(eq.row[3]) && eq.row[3].some(Boolean);
function protectedEquip(role,id) {
  return (role.equipLocks || []).map(Number).includes(id) ||
    Object.values(role.equipments).map(Number).includes(id) || Number(role.forging?.sourceID) === id;
}
function dismantle(eq) {
  if (eq.item.decompose > 0) return [eq.item.decompose,1];
  const quality = eq.row[0] === 2 ? Object.keys(eq.row[2]).length : 0;
  return quality >= 3 && quality <= 5 && eq.item.decomposition > 0 ? [4252+quality-3,eq.item.decomposition] : null;
}
function take(role,id,n) {
  const row = role.PlayerEquip[id];
  if (row[0] === 2 || row[1] === n) delete role.PlayerEquip[id];
  else row[1] -= n;
}
function rpc(method,p) {
  if (!['saleItem','equipResolve','equipBatchResolve','getPlayerAutoConfig','setPlayerAutoConfig'].includes(method)) return null;
  const role = store.get();
  if (method === 'getPlayerAutoConfig') return {eRet:1,at:role.autoEquipment || [0,0,0,0,0]};
  if (method === 'setPlayerAutoConfig') {
    if (!Array.isArray(p.at) || p.at.length !== 5 || p.at.some(n=>n!==0&&n!==1)) return {eRet:2};
    store.update(r=>{r.autoEquipment=[0,...p.at.slice(1)];});
    return {eRet:1,at:store.get().autoEquipment};
  }
  if (method === 'saleItem') {
    if (!Array.isArray(p.saleArr) || !p.saleArr.length || p.saleArr.length > 100) return {eRet:2};
    const totals = new Map();
    for (const row of p.saleArr) {
      if (!Array.isArray(row) || ![1,2].includes(row[0]) || !Number.isSafeInteger(row[2]) || row[2]<1) return {eRet:2};
      const [kind,raw,n] = row, id = Number(raw), key = kind+':'+id;
      const previous = totals.get(key);
      totals.set(key,{kind,id,n:n+(previous?.n || 0)});
    }
    let coins = 0;
    for (const {kind,id,n} of totals.values()) {
      const eq = kind===2 ? getEquip(role,id) : null, item = eq?.item || T.item[id];
      if (!item || item.Price<=0 || kind===1 && item.Type===1) return {eRet:2};
      if (kind===2 && (!eq || protectedEquip(role,id))) return {eRet:5};
      const quantity = kind===2 ? eq.row[0]===2?1:eq.row[1] : role.itemObj[id] || 0;
      if (quantity<n) return {eRet:2};
      coins += item.Price*n;
    }
    store.update(r=>{for(const {kind,id,n} of totals.values())if(kind===2)take(r,id,n);else inv.change(r,id,-n);r.baseValueAy[35]=Math.min(1500000000,r.baseValueAy[35]+coins);});
    return {eRet:1};
  }
  const ids = method==='equipResolve' ? [Number(p.itemID || p.id)] : p.itemIDs || p.ids || p.idArr;
  if (!Array.isArray(ids) || !ids.length || ids.length>500) return {eRet:2};
  const unique = [...new Set(ids.map(Number))], rewards={};
  for (const id of unique) {
    const eq = getEquip(role,id);
    if (!eq || protectedEquip(role,id) || hasGems(eq)) return {eRet:7};
    const result = dismantle(eq);
    if (!result) return {eRet:2};
    rewards[result[0]]=(rewards[result[0]]||0)+result[1];
  }
  store.update(r=>{for(const id of unique){take(r,id,1);for(const name of ['inheritObj','washStats','washEquip'])if(r[name])delete r[name][id];}for(const [id,n]of Object.entries(rewards))inv.change(r,id,n);});
  return {eRet:1,itemID:unique[0],itemIDs:unique,rewardArray:rewards,equipObj:{}};
}
function processNewEquipment(before,result) {
  if (result.eRet!==1 || !result.equipObj || before.forging || !(before.autoEquipment || []).some(Boolean)) return;
  const role = store.get(), operations=[];
  for (const raw of Object.keys(result.equipObj)) {
    const id=Number(raw),eq=getEquip(role,id);
    if (before.PlayerEquip[id] || !eq || eq.row[0]!==2 || protectedEquip(role,id) || role.inheritObj?.[id] || hasGems(eq)) continue;
    const quality=Object.keys(eq.row[2]).length;
    if (!role.autoEquipment[quality] || quality<1 || quality>4) continue;
    const reward=quality<=2 && eq.item.Price>0 ? [4001,eq.item.Price] : dismantle(eq);
    if (reward) operations.push({id,item: eq.item.ID,quality,reward});
  }
  if (!operations.length) return;
  store.update(r=>{for(const op of operations){take(r,op.id,1);inv.change(r,...op.reward);}});
  result.note ||= {};
  result.note.autoObj=operations.map(op=>[op.item,op.id,op.quality,...op.reward]);
  for(const op of operations)delete result.equipObj[op.id];
}
module.exports = {rpc,dismantle,processNewEquipment};
