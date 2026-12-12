const store=require('./store.cjs'),T=require('./config/tables.json'),B=require('./config/battle-config.json').tables;
const ids=require('./equipment-id.cjs'),capacity=require('./equipment-capacity.cjs');require('./inventory.cjs');
const fail=(message,eRet=0)=>({eRet,message});
function box(role){
  const old=role.storageObj;
  if(old!==undefined&&(!old||typeof old!=='object'||Array.isArray(old)))throw Error('仓库记录格式不支持，原数据保持不变');
  // Earlier saves may omit an empty compartment. Normalize missing fields
  // only in the transaction that succeeds; never discard malformed content.
  const value={...old,level:old?.level??1,equip:old?.equip===undefined?{}:old.equip,item:old?.item===undefined?{}:old.item};
  if(!Number.isSafeInteger(value.level)||!B.warehouse[value.level]||
    !value.equip||typeof value.equip!=='object'||Array.isArray(value.equip)||
    !value.item||typeof value.item!=='object'||Array.isArray(value.item))throw Error('仓库记录格式不支持，原数据保持不变');
  return value;
}
function canUpgrade(role,cfg){
  // Native upgradeStorage has no house ID. SpecialNpcUI checks the current
  // house; the server checks owned house eligibility without a stale map gate.
  const houses=new Set(Object.values(B.house).flatMap(row=>[String(row.mapid),String(row.mapid_real)]));
  return Object.entries(role.marryObj?.houseObj||{}).some(([id,type])=>houses.has(id)&&['number','string'].includes(typeof type)&&Number.isSafeInteger(Number(type))&&Number(type)>=1&&Number(type)<=cfg.conditions);
}
function countStored(equip){
  return Object.entries(equip).filter(([id,row])=>{
    if(!Array.isArray(row)||![1,2].includes(row[0]))throw Error('仓库装备记录格式不支持，原数据保持不变');
    const cfg=T.item[row[0]===2?row[1]:id];return row[1]>0&&cfg?.EquipType>0&&cfg.EquipType<8;
  }).length;
}
function rpc(method,p){
  if(!['PushEquip','PopEquip','upgradeStorage'].includes(method))return null;
  const role=store.get();let s;
  try{s=box(role);}catch(error){return fail(error.message);}
  if(method==='upgradeStorage'){
    const cfg=B.warehouse[s.level];
    if(!B.warehouse[s.level+1]||cfg.conditions<=0)return fail('你的仓库容量已经达到最大',3);
    if(!canUpgrade(role,cfg))return fail('你的房子太小了，无法继续扩充仓库容量');
    if(role.curGold<cfg.price)return fail('金条不足',2);
    store.update(r=>{r.storageObj=structuredClone(s);r.storageObj.level++;r.curGold-=cfg.price;});
    return {eRet:1,level:s.level+1};
  }
  const raw=Number(p.ItemID),n=Number(p.ItemNum),id=String(raw),push=method==='PushEquip';
  if(!Number.isSafeInteger(raw)||raw<=0||!Number.isSafeInteger(n)||n<1)return fail('存取数量或物品无效');
  try{ids.assertUnambiguous(role,id);}catch(error){return fail(error.message);}
  const row=(push?role.PlayerEquip:s.equip)?.[id],gear=!!row,unique=row?.[0]===2;
  const itemID=unique?row[1]:raw,item=T.item[itemID];
  if(!item||gear&&(!Array.isArray(row)||![1,2].includes(row[0])))return fail('存取物品记录无效');
  const amount=gear?(unique?1:row[1]):(push?role.itemObj:s.item)?.[id]||0;
  if(!Number.isSafeInteger(amount)||amount<n||unique&&n!==1)return fail('物品数量不足');
  if(push){
    if(item.save===1||item.Effect===75)return fail('该道具无法存入仓库',6);
    if((role.equipLocks||[]).map(String).includes(id))return fail('装备已锁定，请先解锁',11);
    if(Object.values(role.equipments||{}).some(value=>String(value)===id))return fail('请先卸下装备',6);
    if(String(role.forging?.sourceID)===id)return fail('该装备正在重铸，请先完成重铸',6);
    if(gear&&!s.equip[id]&&item.EquipType>0&&item.EquipType<8&&countStored(s.equip)>=B.warehouse[s.level].capacity)
      return fail('你的仓库已经满，无法再放入装备',4);
  }else if(gear&&!role.PlayerEquip[id]&&![8,9].includes(item.EquipType)&&capacity.count(role)>=capacity.capacity)
    return fail('你的背包已满，无法再取出装备',3);
  const destination=(push?(gear?s.equip:s.item):(gear?role.PlayerEquip:role.itemObj))[id];
  if(unique&&destination)return fail('装备 ID 冲突，原数据保持不变');
  if(!unique){
    if(gear&&destination&&(!Array.isArray(destination)||destination[0]!==1))return fail('装备 ID 冲突，原数据保持不变');
    const total=(gear?destination?.[1]:destination)||0;
    if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(total+n))return fail('物品数量超出安全范围');
  }
  let moved;
  store.update(r=>{
    const target=r.storageObj=structuredClone(s),from=push?(gear?r.PlayerEquip:r.itemObj):(gear?target.equip:target.item),to=push?(gear?target.equip:target.item):(gear?r.PlayerEquip:r.itemObj);
    if(gear){
      moved=structuredClone(from[id]);
      if(unique){to[id]=moved;delete from[id];}
      else{to[id]||=[1,0,...moved.slice(2)];to[id][1]+=n;from[id][1]-=n;if(!from[id][1])delete from[id];moved[1]=n;}
    }else{from[id]-=n;if(!from[id])delete from[id];to[id]=(to[id]||0)+n;moved=[1,n];}
    // IceBedModel removes the pin after every deposit, including partial stacks.
    if(push&&Array.isArray(r.itemSort))r.itemSort=r.itemSort.filter(value=>Number(value)!==raw);
  });
  return {eRet:1,ItemID:raw,ItemNum:n,storageItem:moved};
}
module.exports={rpc,canUpgrade,countStored};
