// Native DemonModel / EquipRestoreUI: remove socketing, refund the original
// punch materials, and pay each installed crystal's native removal fee.
const store=require('./store.cjs'),inventory=require('./gameplay-inventory.cjs');
const B=require('./config/battle-config.json').tables;
function pairs(value){return String(value).split('|').map(pair=>pair.split(',').map(Number));}
function rpc(method,p={}){
  if(method!=='equipPunchDisassembly')return null;
  const fail=(message,eRet=0)=>({eRet,localUnsupported:true,message});
  const id=Number(p.id),role=store.get(),row=role.PlayerEquip[id];
  if(!['number','string'].includes(typeof p.id)||!/^[1-9]\d*$/.test(String(p.id))||!Number.isSafeInteger(id)||!row)return fail('装备不存在',4);
  try{require('./equipment-id.cjs').assertUnambiguous(role,id);}catch(error){return fail(error.message);}
  if(Object.values(role.equipments).some(value=>Number(value)===id))return fail('请先卸下装备',2);
  if((role.equipLocks||[]).some(value=>Number(value)===id))return fail('请先解除装备锁定',3);
  if(role.forging?.sourceID==id)return fail('请先完成重铸');
  if(row[0]!==2||!Array.isArray(row[3]))return fail('该装备尚未锻魂',5);
  const item=Number(role.inheritObj?.[id]?.[0]||row[1]),cfg=B.equip_punch[item];
  if(!cfg)return fail('原锻魂配置缺失，装备已保留');
  const costs={},refunds={};
  function add(map,key,n){if(!B.item[key]||!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger((map[key]||0)+n))throw Error('原返魂费用配置无效');map[key]=(map[key]||0)+n;}
  try{
    for(const gemId of row[3])if(gemId){
      const gem=role.gemData?.[gemId],price=gem&&Object.values(B.gemsprice).find(x=>x.quality===B.item[gem[0]]?.quality);
      if(!price)throw Error('魂晶记录或原拆除费用缺失，装备已保留');
      for(const [key,n]of pairs(price.remove))add(costs,key,n);
    }
    for(const [key,n]of pairs(cfg.material))add(refunds,key,n);
    if(Object.entries(costs).some(([key,n])=>inventory.count(role,key)<n))return fail('拆除魂晶所需材料不足',8);
    for(const [key,n]of Object.entries(refunds))if(!Number.isSafeInteger(inventory.count(role,key)-(costs[key]||0)+n))return fail('返还材料数量超出有效范围');
    store.update(draft=>{
      if(!inventory.pay(draft,Object.entries(costs).map(([key,n])=>[Number(key),n])))throw Error('拆除魂晶所需材料不足');
      draft.PlayerEquip[id][3]=0;
      for(const gem of Object.values(draft.gemData||{}))if(Array.isArray(gem)&&Array.isArray(gem[3]))gem[3]=gem[3].filter(value=>Number(value)!==id);
      for(const [key,n]of Object.entries(refunds))inventory.change(draft,Number(key),n);
    });
  }catch(error){return fail(error.message);}
  return {eRet:1,equipId:id,rewardArray:refunds};
}
module.exports={rpc};
