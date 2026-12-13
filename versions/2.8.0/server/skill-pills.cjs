// Effect 41: SkillUpgradeModel.useItemUpgradeSkillList and UpMedicinalUI's
// judgeIsTipEnought/getItemMaxNum. Pills add cultivation, not player potential.
const B=require('./config/battle-config.json').tables,C=require('./config/constants.json');
const inventory=require('./gameplay-inventory.cjs');
const failed=message=>({eRet:0,localUnsupported:true,message});
function positive(value){
  if(!['string','number'].includes(typeof value)||!/^\d+$/.test(String(value)))return 0;
  const number=Number(value);return Number.isSafeInteger(number)&&number>0?number:0;
}
function plan(role,p){
  const skillID=positive(p.skillID),propID=positive(p.propID),propNum=positive(p.propNum);
  const skill=B.skill[skillID],item=B.item[propID],current=role.skillMap?.[skillID];
  if(!propNum||!item||item.Type!==2||item.Effect!==41||!Number.isSafeInteger(item.Data1)||item.Data1<=0)
    throw Error('混元丹或使用数量无效');
  if(!skill||!current||[1,3].includes(skill.Type)||[1,3].includes(skill.Type1))
    throw Error('该武学不能使用混元丹');
  const seen=new Set([skillID]);let next=skill;
  while(next.Replace){
    if(seen.has(next.Replace)||!B.skill[next.Replace])throw Error('武学替代关系无效');
    if(role.skillMap?.[next.Replace]?.[0]>0)throw Error('该武学已被新的武学替代');
    seen.add(next.Replace);next=B.skill[next.Replace];
  }
  if(!Array.isArray(current)||current.length!==3||!Number.isSafeInteger(current[0])||current[0]<1||
    !Number.isFinite(current[1])||current[1]<0||!Number.isSafeInteger(current[2])||current[2]<0)
    throw Error('武学修炼记录无效');
  const coefficient=require('./training-rules.cjs').skillCoefficient(role,skillID);
  if(!Number.isFinite(coefficient)||coefficient<=0)throw Error('武学修炼系数无效');
  const baseID={2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6}[skill.Type];
  const perception=require('./battle-runtime.cjs').player(role).perception.getRawValue();
  // CFMgr.getMaxSkillLevel counts level rows, then takes min(constant 41,count).
  const cap=Math.min(Number(C[41]),Object.keys(B.level).length,
    Math.floor((role.skillMap?.[baseID]?.[0]||0)+perception/Number(C[34])));
  if(!Number.isSafeInteger(cap)||cap<1)throw Error('武学修炼上限无效');
  const need=lv=>{
    const value=Math.floor(B.level[lv]?.SkillPotential*coefficient);
    if(!Number.isSafeInteger(value)||value<=0)throw Error('武学升级数据无效');
    return value;
  };
  const stopped=lv=>lv>=cap||B.level[lv]?.NeedBreak===1&&current[2]<lv||lv>=99&&lv>current[2]+10;
  if(stopped(current[0]))throw Error('武学已达修炼上限或需要先突破');
  if(current[1]>=need(current[0]))throw Error('武学进度需要先结算');
  let capacity=-current[1],limit=current[0];
  do{capacity+=need(limit);limit++;}while(!stopped(limit));
  const max=Math.ceil(capacity/item.Data1);
  if(propNum>max)throw Error('使用数量超过本次修炼上限');
  if(!Number.isSafeInteger(inventory.count(role,propID))||inventory.count(role,propID)<propNum)
    throw Error('混元丹数量不足');
  const requested=propNum*item.Data1;
  if(!Number.isSafeInteger(requested))throw Error('混元丹修炼量超出有效范围');
  // Native maximum selection includes the last whole pill that reaches the
  // boundary; its simulated remainder is discarded at that boundary.
  let remaining=Math.min(requested,capacity),lv=current[0],progress=current[1];
  while(remaining>0){
    const step=Math.min(remaining,need(lv)-progress);progress+=step;remaining-=step;
    if(progress>=need(lv)){lv++;progress=0;}
  }
  return {skillID,propID,propNum,row:[lv,progress,current[2]]};
}
function rpc(method,p={}){
  if(method!=='ChooseFixDan')return null;
  const store=require('./store.cjs');let result;
  try{
    store.update(role=>{
      result=plan(role,p);inventory.change(role,result.propID,-result.propNum);role.skillMap[result.skillID]=result.row;
      require('./skill-catalog.cjs').unlock(role);
    });
    return {eRet:1,skillID:result.skillID,propID:result.propID,propNum:result.propNum,itemID:result.propID,itemNum:result.propNum};
  }catch(error){return failed(error.message);}
}
module.exports={rpc,plan};
