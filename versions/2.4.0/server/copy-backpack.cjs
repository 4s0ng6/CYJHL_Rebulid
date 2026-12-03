// Replace loose inventory while retaining worn equipment and the warehouse.
const ids=require('./equipment-id.cjs');
const sockets=row=>row?.[0]===2&&Array.isArray(row[3])?row[3]:[];
function copy(source,target){
  ids.assertUnambiguous(source);ids.assertUnambiguous(target);
  const wornCounts=r=>Object.values(r.equipments||{}).filter(Boolean).reduce((out,id)=>{out[id]=(out[id]||0)+1;return out;},{});
  const sw=wornCounts(source),tw=wornCounts(target),equips={},gems={},gemMap={},equipMap={};
  // bd/jc are the target role's combination/refinement progress. Keep future
  // non-UID metadata opaque, outside the socket-reference reconstruction.
  const gemMetadata=Object.fromEntries(Object.entries(target.gemData||{}).filter(([key])=>!/^\d+$/.test(key)).map(([key,value])=>[key,structuredClone(value)]));
  const kept=new Set([...Object.keys(tw),...Object.keys(target.storageObj?.equip||{})]);
  const metadata=Object.fromEntries(ids.metadata.map(key=>[key,Object.fromEntries(Object.entries(target[key]||{}).filter(([id])=>kept.has(id)).map(([id,row])=>[id,structuredClone(row)]))]));
  const reserved=ids.references(target),nextID=ids.allocator(source,target);
  let nextGem=20000000;
  for(const role of [source,target]){
    for(const key of ['gemData','gemPending'])for(const id of Object.keys(role[key]||{}))if(Number.isSafeInteger(Number(id)))nextGem=Math.max(nextGem,Number(id));
    for(const row of [...Object.values(role.PlayerEquip||{}),...Object.values(role.storageObj?.equip||{})])for(const gem of sockets(row))if(Number.isSafeInteger(Number(gem)))nextGem=Math.max(nextGem,Number(gem));
  }
  const allocGem=()=>{if(!Number.isSafeInteger(nextGem+1))throw Error('魂晶编号已超出安全范围');return String(++nextGem);};
  const retainGem=row=>{for(const gem of sockets(row))if(gem){
    if(!Array.isArray(target.gemData?.[gem]))throw Error('保留装备的魂晶记录缺失，原数据保持不变');
    gems[gem]=structuredClone(target.gemData[gem]);
  }};
  for(const row of Object.values(target.storageObj?.equip||{}))retainGem(row);
  for(const [id,count]of Object.entries(tw)){
    const row=target.PlayerEquip[id];if(!row)continue;equips[id]=structuredClone(row);if(row[0]===1)equips[id][1]=count;retainGem(row);
  }
  const retainedGems=new Set(Object.keys(gems).filter(key=>/^\d+$/.test(key)));
  for(const [id,row]of Object.entries(source.gemData||{})){
    if(!/^\d+$/.test(id))continue;
    const key=Object.hasOwn(gems,id)?allocGem():id;gemMap[id]=Number(key);gems[key]=structuredClone(row);
  }
  for(const [id,original]of Object.entries(source.PlayerEquip||{})){
    const row=structuredClone(original);
    if(row[0]===1){
      row[1]=Math.max(0,row[1]-(sw[id]||0));if(!row[1])continue;
      if(target.storageObj?.equip?.[id]?.[0]===2)throw Error('装备类型编号冲突，原数据保持不变');
      if(equips[id]){if(equips[id][0]!==1)throw Error('装备类型编号冲突，原数据保持不变');equips[id][1]+=row[1];equipMap[id]=Number(id);continue;}
    }else if(sw[id])continue;
    const key=row[0]===2&&reserved.has(Number(id))?String(nextID()):id;
    if(row[0]===2&&Array.isArray(row[3]))row[3]=row[3].map(g=>{
      if(g&&!gemMap[g])throw Error('复制装备的魂晶记录缺失，原数据保持不变');return g?gemMap[g]:0;
    });
    equips[key]=row;equipMap[id]=Number(key);
  }
  const missingReturns={};
  for(const [oldID,newID]of Object.entries(equipMap))for(const field of ids.metadata){
    if(source[field]?.[oldID]===undefined||kept.has(String(newID)))continue;
    const row=structuredClone(source[field][oldID]);
    if(field==='inheritOrigins'&&row&&row.returnedID){
      const returned=row.returnedID;
      // A returned unique item outside the copied loose inventory stays absent;
      // its reference must never accidentally select the target's other item.
      row.returnedID=equipMap[returned]||((Number(returned)>10000000)?(missingReturns[returned]||=(nextID())):returned);
    }
    metadata[field][newID]=row;
  }
  for(const row of Object.values(gems))if(Array.isArray(row)&&Array.isArray(row[3]))row[3]=[];
  for(const [id,row]of [...Object.entries(target.storageObj?.equip||{}),...Object.entries(equips)])
    for(const gem of sockets(row))if(gem&&Array.isArray(gems[gem])&&Array.isArray(gems[gem][3]))gems[gem][3].push(Number(id));
  const pending={};
  for(const [id,row]of Object.entries(target.gemPending||{}))if(retainedGems.has(id))pending[id]=structuredClone(row);
  for(const [id,row]of Object.entries(source.gemPending||{}))if(gemMap[id])pending[gemMap[id]]=structuredClone(row);
  target.itemObj=structuredClone(source.itemObj||{});target.PlayerEquip=equips;target.gemData={...gemMetadata,...gems};
  for(const [field,rows]of Object.entries(metadata))if(target[field]!==undefined||Object.keys(rows).length)target[field]=rows;
  if(target.gemPending!==undefined||Object.keys(pending).length)target.gemPending=pending;
  target.equipLocks=(target.equipLocks||[]).filter(id=>kept.has(String(id)));
  target.gemLocks=(target.gemLocks||[]).filter(id=>retainedGems.has(String(id)));
}
module.exports={copy};
