// InventoryDB.useItem(19), BatchUsedUI.check19/onBuyClick and RECOVER_YOUNG.
// Age remains chronological; the native entity subtracts youngTimes for display.
const T=require('./config/tables.json'),C=require('./config/constants.json'),inventory=require('./gameplay-inventory.cjs');
const integer=v=>['string','number'].includes(typeof v)&&/^[1-9]\d*$/.test(String(v))&&Number.isSafeInteger(Number(v));
function valid(value){return value===undefined||Number.isSafeInteger(value)&&value>=0;}
function value(role){return valid(role.youngTimes)?role.youngTimes||0:0;}
function failure(eRet,message){return Object.assign(Error(message),{eRet});}
function plan(role,p){
  const id=Number(p.itemID),n=Number(p.itemNum),item=T.item[id];
  if(!integer(p.itemID)||!integer(p.itemNum)||item?.Type!==2||item.Effect!==19||!Number.isSafeInteger(item.Data1)||item.Data1<=0)
    throw failure(0,'金丹道具或数量无效');
  if(!valid(role.youngTimes))throw failure(0,'减龄记录异常，请检查存档');
  const used=value(role),age=Math.floor(require('./battle-runtime.cjs').player(role).age.finalValue),cap=Number(C[72]);
  if(!Number.isSafeInteger(age)||!Number.isSafeInteger(cap)||cap<0)throw failure(0,'年龄配置无效');
  if(age<40)throw failure(2,'未满四十岁');
  if(used>cap)throw failure(4,'已达到金丹累计上限');
  if(age-23<=used)throw failure(3,'已经恢复青春');
  // The original batch selector uses ceil, allowing one final whole pill.
  if(n>Math.ceil((age-used-23)/item.Data1))throw failure(3,'金丹数量超过恢复青春所需');
  const total=used+n*item.Data1;
  if(!Number.isSafeInteger(total)||total>cap)throw failure(4,'已达到金丹累计上限');
  if(inventory.count(role,id)<n)throw failure(0,'道具数量不足');
  return {itemID:id,itemNum:n,youngTimes:total};
}
function rpc(method,p){
  if(method!=='recoverYoung')return null;
  try{
    const store=require('./store.cjs');let result;
    store.update(role=>{result=plan(role,p);inventory.change(role,result.itemID,-result.itemNum);role.youngTimes=result.youngTimes;});
    return {eRet:1,...result};
  }catch(error){return {eRet:error.eRet??0,...(!error.eRet?{localUnsupported:true,message:error.message}:{})};}
}
module.exports={value,plan,rpc};
