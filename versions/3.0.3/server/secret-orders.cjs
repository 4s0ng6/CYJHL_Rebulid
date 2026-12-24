'use strict';
const fs=require('node:fs'), path=require('node:path'), {createHash}=require('node:crypto');
const store=require('./store.cjs'), inventory=require('./inventory.cjs');
const {item}=require('./config/tables.json');
const file=path.join(store.dir,'secret-orders.json');

function keyOf(value) {
  if(typeof value!=='string')return '';
  const key=value.trim().normalize('NFC');
  return key.length<=32 && !/[\x00-\x1f\x7f]/.test(key) ? key : '';
}

function rewards(rows) {
  const checked = inventory.validate(rows);
  if (new Set(checked.map(row => row.key)).size !== checked.length) throw Error('暗号奖励重复');
  return checked;
}
function read() {
  let state;
  try { state=JSON.parse(fs.readFileSync(file,'utf8')); }
  catch(error) {
    if(error.code==='ENOENT')return {version:1,revision:0,orders:[]};
    throw Error('无法读取全服暗号设置，已保留原文件');
  }
  const seen=new Set();
  if(state?.version!==1||!Number.isSafeInteger(state.revision)||state.revision<0||!Array.isArray(state.orders))
    throw Error('全服暗号设置版本或内容无效');
  for(const row of state.orders) {
    const key=keyOf(row?.key);
    if(!key||key!==row.key||seen.has(key)||typeof row.enabled!=='boolean')throw Error('全服暗号设置无效');
    seen.add(key);
    rewards(row.rows);
  }
  return state;
}
function configure(input) {
  const state=read();
  if(input?.revision!==state.revision)throw Object.assign(Error('暗号设置已更新，请刷新后重试'),{code:'STALE_ORDERS'});
  const key=keyOf(input.key);
  if(!key)throw Error('请填写 1 至 32 个字符的暗号');
  const i=state.orders.findIndex(row=>row.key===key);
  if(input.action==='save'){
    const rows=rewards(input.rows).map(({key,quantity})=>({key,quantity}));
    if(i<0)state.orders.push({key,enabled:true,rows});
    else state.orders[i].rows=rows;
  }else if(i>=0&&input.action==='enable'&&typeof input.enabled==='boolean'){
    state.orders[i].enabled=input.enabled;
  }else if(i>=0&&input.action==='remove'){
    state.orders.splice(i,1);
  }else throw Error('暗号不存在或操作无效');
  if(!Number.isSafeInteger(++state.revision))throw Error('暗号设置修订号无效');
  require('./backup-files.cjs').write(file,state);
  return state;
}

function receiptIDs(ledger) {
  if(ledger===undefined)return [];
  if(!ledger||ledger.version!==1||!Array.isArray(ledger.ids)||
     ledger.ids.some(value=>typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value)))
    throw Error('暗号领取记录无效，已保留原数据');
  return ledger.ids;
}
// Deleted characters leave their account-wide receipts on the credential
// record. Active characters still commit the grant and receipt together.
function claimed(account,id) {
  if(require('./accounts.cjs').hasRetiredOrder(account,id))return true;
  return store.withGlobal(()=>store.globalList().some(row=>{
    if(row.account!==account)return false;
    return store.withRole(row.roleID,()=>receiptIDs(store.get().secretOrderClaims).includes(id));
  }));
}
function claim(p) {
  const role=store.get(), key=keyOf(p.secretKey);
  if(!key||role.creationPending||Number(p.roleID)!==role.roleID)return {eRet:2};
  try {
    const order=read().orders.find(row=>row.key===key);
    if(!order)return {eRet:2};
    if(!order.enabled)return {eRet:4};
    const id=createHash('sha256').update(key).digest('hex');
    if(claimed(role.baseValueAy[0],id))return {eRet:3};
    const awardData={}, equipObj={};
    const rows=rewards(order.rows);
    const saved=store.update(next=>{
      for(const row of rows){
        const {quantity:n,itemID}=row;
        const gear=row.kind==='item'&&item[itemID].EquipType>0;
        inventory.grant(next,row,1e12);
        if(gear)equipObj[itemID]=[1,n,0];
        else awardData[itemID]=n;
      }
      (next.secretOrderClaims||={version:1,ids:[]}).ids.push(id);
    });
    return {eRet:1,roleID:role.roleID,awardData,equipObj,psych:saved.veinObj?.[0]||0};
  }catch(error){
    return {eRet:0,localUnsupported:true,message:error.code?'暗号奖励未写入，请重试':error.message};
  }
}
module.exports={read,configure,claim,receiptIDs};
