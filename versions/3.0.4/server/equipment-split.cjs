const store=require('./store.cjs'),T=require('./config/tables.json'),B=require('./config/battle-config.json').tables,C=require('./config/constants.json');
const {integer}=require('./consumable-quantity.cjs'),inventory=require('./gameplay-inventory.cjs');
const equipment=require('./equipment-id.cjs'),{validAttrs}=require('./washing.cjs');
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
// EquipSplitUI.refreshCost and UpgradeEquipModel.getRdAttrType.
function cost(itemID,types){
  return types.reduce((sum,type)=>{
    const band=type>=9&&type<=11?8:type>=12&&type<=17?9:type===18?10:type===19?11:type;
    return sum+B.equip_uppay[band]?.gold*(T.item[itemID]?.EquipType===1?2:1);
  },C[409]);
}
function rpc(method,p){
  if(method!=='equipInheritSplit')return null;
  const r=store.get(),id=integer(p.id),row=r.PlayerEquip[id],binding=r.inheritObj?.[id];
  const fail=message=>({eRet:0,localUnsupported:true,message});
  try{equipment.assertUnambiguous(r,id);}catch(error){return fail(error.message);}
  if(!(id>0)||!Array.isArray(row)||row[0]!==2||!Number.isSafeInteger(row[1])||!validAttrs(row[2])||
      !Array.isArray(binding)||binding.length!==1||!Number.isSafeInteger(binding[0]))
    return fail('该装备没有可用的传承外观');
  const shell=binding[0],original=T.item[row[1]],target=T.item[shell];
  if(original?.Type!==1||target?.Type!==1||original.EquipType!==target.EquipType||original.WeaponType!==target.WeaponType)
    return fail('传承装备记录异常，原数据已保留');
  const types=p.attrTypes===undefined?[]:p.attrTypes;
  if(!Array.isArray(types)||types.some(type=>!Number.isInteger(type)||!Object.hasOwn(row[2],type))||
      new Set(types).size!==types.length)return fail('保留属性选择无效');
  const now=Date.now();
  if(r.equipSqlitTime!==undefined&&!natural(r.equipSqlitTime))return fail('返魂冷却记录异常');
  if(r.equipSqlitTime&&now<r.equipSqlitTime+C[411]*86400000)return {eRet:2,message:'返魂仍在冷却中'};
  const price=cost(row[1],types);
  if(!natural(price)||!inventory.canPay(r,{1:price}))return {eRet:3,message:'金条不足或价格异常'};
  const unavailable=key=>!Array.isArray(r.equipLocks||[])||(r.equipLocks||[]).map(Number).includes(key)||
    Object.values(r.equipments||{}).map(Number).includes(key)||Number(r.forging?.sourceID)===key;
  if(unavailable(id))return fail('请先卸下、解锁装备并完成重铸');
  const origin=r.inheritOrigins?.[id],returnedID=origin?.returnedID,returnedRow=r.PlayerEquip[returnedID];
  if(r.inheritOrigins!==undefined&&!record(r.inheritOrigins)||origin!==undefined&&
      (!record(origin)||!Number.isSafeInteger(returnedID)||returnedID<=0||returnedID===id||
       !Number.isSafeInteger(origin.shell)||T.item[origin.shell]?.EquipType!==original.EquipType||
       T.item[origin.shell]?.WeaponType!==original.WeaponType||
       origin.returnKind!==undefined&&origin.returnKind!=='previousShell'))
    return fail('传承返还记录异常，原数据已保留');
  const oldTargetReturned=origin&&origin.returnKind!=='previousShell';
  const replace=oldTargetReturned&&shell!==origin.shell;
  if(replace&&(!equipment.removable(r,returnedID)||unavailable(returnedID)||
      (returnedRow[0]===2?returnedRow[1]:returnedID)!==origin.shell||
      equipment.metadata.some(k=>Object.hasOwn(r[k]||{},returnedID))))
    return fail('请先将传承返回的主装备取回背包并卸下、解锁，以保留升级后的套装');
  // The original shell can already have been returned during inheritance.
  // An old UID can also occupy the table ID. Keep it and allocate a new UID.
  const returnPlain=!oldTargetReturned || replace&&returnedRow[0]===1;
  const collision=returnPlain && r.PlayerEquip[shell]?.[0]===2;
  if(returnPlain&&!collision&&!inventory.canCredit(r,shell,1))return fail('返还装备库存异常，已保留原数据');
  const uid=collision?equipment.allocator(r)():0,equipObj={};
  const after=store.update(role=>{
    delete role.inheritObj[id];delete role.inheritOrigins?.[id];delete role.washEquip?.[id];delete role.washStats?.[id];
    if(replace){
      if(returnedRow[0]===2){
        role.PlayerEquip[returnedID][1]=shell;
        equipObj[returnedID]=role.PlayerEquip[returnedID];
      }else inventory.change(role,returnedID,-1);
    }
    if(collision){
      role.PlayerEquip[uid]=[2,shell,{},0,0];equipObj[uid]=role.PlayerEquip[uid];
    }else if(returnPlain){
      inventory.change(role,shell,1);equipObj[shell]=[1,1,0];
    }
    if(price)inventory.change(role,1,-price);
    role.equipSqlitTime=now;
    for(const type of Object.keys(row[2]))if(!types.includes(Number(type)))delete role.PlayerEquip[id][2][type];
  });
  return {eRet:1,playerEquip:{[id]:after.PlayerEquip[id]},equipObj,delEquipInherit:id,
    equipSqlitTime:after.equipSqlitTime,curGold:after.curGold};
}
module.exports={rpc,cost};
