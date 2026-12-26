// Instance IDs remain reserved while an owned container or equipment-specific
// record refers to them. Plain stacks keep their original item-table IDs.
const BASE=10000000;
const numeric=value=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):0;
const metadata=['inheritObj','inheritOrigins','washEquip','washStats'];
function references(role){
  const result=new Set(),add=value=>{const id=numeric(value);if(id)result.add(id);};
  for(const rows of [role.PlayerEquip,role.storageObj?.equip,...metadata.map(key=>role[key])])
    for(const id of Object.keys(rows||{}))add(id);
  for(const rows of [role.equipments,role.wulinLoadout?.PlayerEquipments])for(const id of Object.values(rows||{}))add(id);
  for(const id of role.equipLocks||[])add(id);
  add(role.forging?.sourceID);
  for(const row of Object.values(role.inheritOrigins||{}))add(row?.returnedID);
  for(const row of Object.values(role.gemData||{}))if(Array.isArray(row))for(const id of Array.isArray(row[3])?row[3]:[row[3]])add(id);
  return result;
}
function allocator(...roles){
  let last=BASE;
  for(const role of roles)for(const id of references(role))last=Math.max(last,id);
  return ()=>{if(!Number.isSafeInteger(last+1))throw Error('装备编号已超出安全范围，原数据保持不变');return ++last;};
}
function assertUnambiguous(role,id){
  const ids=id===undefined?Object.keys(role.storageObj?.equip||{}):[String(id)];
  for(const key of ids){
    const bag=role.PlayerEquip?.[key],stored=role.storageObj?.equip?.[key];
    if(bag&&stored&&(bag[0]===2||stored[0]===2))
      throw Error('装备编号 '+key+' 在背包与仓库重复，原数据已保留，请联系管理员核对');
  }
}
// A crystal may still refer to its owner when an old item row has lost its
// sockets. The native inventory also accepts a single binding instead of a list.
function crystalBound(role,id) {
  return Object.values(role.gemData||{}).some(row=>Array.isArray(row) &&
    (Array.isArray(row[3])?row[3]:[row[3]]).some(uid=>Number(uid)===id));
}
function plainOrInstance(row) {
  if (!Array.isArray(row) || !Number.isSafeInteger(row[1]) || row[1]<1) return false;
  if (row[0]===1) return row.length===2 || row.length===3 && Number.isSafeInteger(row[2]) && row[2]>=0;
  return row[0]===2 && row.length>=3 && row.length<=5 &&
    row[2] && typeof row[2]==='object' && !Array.isArray(row[2]) &&
    (row[3]===undefined || row[3]===0 || row[3] && typeof row[3]==='object' &&
      !Array.isArray(row[3]) && !Object.keys(row[3]).length);
}
function removable(role,id) {
  if (!Number.isSafeInteger(id) || id<=0 || !plainOrInstance(role.PlayerEquip?.[id]) || crystalBound(role,id))
    return false;
  try { assertUnambiguous(role,id); } catch { return false; }
  return true;
}
// Recipes and exchanges specify an item-table ID, never an equipment UID.
// A worn, reserved or modified stack cannot be substituted for a loose item.
function spendableStack(role,id) {
  return role.PlayerEquip?.[id]?.[0]===1 && removable(role,id) &&
    (!role.equipLocks || Array.isArray(role.equipLocks) && !role.equipLocks.map(Number).includes(id)) &&
    !Object.values(role.equipments||{}).map(Number).includes(id) &&
    Number(role.forging?.sourceID)!==id && !metadata.some(key=>Object.hasOwn(role[key]||{},id)) &&
    !Object.values(role.inheritOrigins||{}).some(row=>Number(row?.returnedID)===id);
}
module.exports={allocator,references,assertUnambiguous,metadata,crystalBound,removable,spendableStack};
