const store=require('./store.cjs'),T=require('./config/tables.json'),B=require('./config/battle-config.json').tables,C=require('./config/constants.json');
function cost(itemID,types){return types.reduce((sum,type)=>{const band=type>=9&&type<=11?8:type>=12&&type<=17?9:type===18?10:type===19?11:type;return sum+Number(B.equip_uppay[band]?.gold||0)*(T.item[itemID]?.EquipType===1?2:1);},Number(C[409])||0);}
function rpc(method,p){
 if(method!=='equipInheritSplit')return null;
 const r=store.get(),id=Number(p.id),row=r.PlayerEquip[id],shell=Number(r.inheritObj?.[id]?.[0]),fail=message=>({eRet:0,message});
 try{require('./equipment-id.cjs').assertUnambiguous(r,id);}catch(error){return fail(error.message);}
 if(!row||row[0]!==2||!T.item[shell])return fail('该装备没有传承外观');
 const types=p.attrTypes||[];
 if(!Array.isArray(types)||types.some(type=>!Number.isInteger(type)||type<1||type>19||!Object.hasOwn(row[2]||{},type))||new Set(types).size!==types.length)return fail('保留属性选择无效');
 const now=Date.now();if(r.equipSqlitTime&&now<r.equipSqlitTime+Number(C[411])*86400000)return {eRet:2,message:'返魂仍在冷却中'};
 const price=cost(row[1],types);if(r.curGold<price)return {eRet:3,message:'金条不足'};
 if((r.equipLocks||[]).map(Number).includes(id)||Object.values(r.equipments).map(Number).includes(id)||r.forging?.sourceID==id)return fail('请先卸下、解锁装备并完成重铸');
 const origin=r.inheritOrigins?.[id],returnedID=origin?.returnedID,returnedRow=r.PlayerEquip[returnedID],returnedItem=returnedRow&&(returnedRow[0]===2?returnedRow[1]:Number(returnedID));
 const oldTargetReturned=origin&&origin.returnKind!=='previousShell';
 const reuse=oldTargetReturned&&returnedRow&&returnedItem===origin.shell&&!r.inheritObj?.[returnedID]&&!Object.values(r.equipments).map(Number).includes(Number(returnedID));
 if(oldTargetReturned&&shell!==origin.shell&&!reuse)return fail('请先将传承返回的主装备取回背包并卸下，以保留升级后的套装');
 const uid=require('./equipment-id.cjs').allocator(r)(),equipObj={};
 store.update(role=>{
  delete role.inheritObj[id];delete role.inheritOrigins?.[id];delete role.washEquip?.[id];delete role.washStats?.[id];
  if(reuse&&returnedItem!==shell){if(returnedRow[0]===2){role.PlayerEquip[returnedID][1]=shell;equipObj[returnedID]=role.PlayerEquip[returnedID];}else{role.PlayerEquip[returnedID][1]--;if(!role.PlayerEquip[returnedID][1])delete role.PlayerEquip[returnedID];role.PlayerEquip[shell]=[1,(role.PlayerEquip[shell]?.[1]||0)+1,0];equipObj[shell]=[1,1,0];}}
  else if(!oldTargetReturned){if(!role.PlayerEquip[shell]||role.PlayerEquip[shell][0]===1){role.PlayerEquip[shell]=[1,(role.PlayerEquip[shell]?.[1]||0)+1,0];equipObj[shell]=[1,1,0];}else{role.PlayerEquip[uid]=[2,shell,{},0,0];equipObj[uid]=role.PlayerEquip[uid];}}
  role.curGold-=price;role.equipSqlitTime=now;
  // Unchecked affixes are not retained by the original split selection.
  for(const type of Object.keys(role.PlayerEquip[id][2]||{}))if(!types.includes(Number(type)))delete role.PlayerEquip[id][2][type];
 });
 return {eRet:1,playerEquip:{[id]:store.get().PlayerEquip[id]},equipObj,delEquipInherit:id,equipSqlitTime:store.get().equipSqlitTime,curGold:store.get().curGold};
}
module.exports={rpc,cost};
