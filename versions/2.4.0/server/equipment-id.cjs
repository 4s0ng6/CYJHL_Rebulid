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
  for(const row of Object.values(role.gemData||{}))if(Array.isArray(row)&&Array.isArray(row[3]))for(const id of row[3])add(id);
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
module.exports={allocator,references,assertUnambiguous,metadata};
