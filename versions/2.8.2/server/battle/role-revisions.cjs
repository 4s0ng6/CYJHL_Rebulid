// Combat rooms freeze the administrative identity, not ordinary save revisions.
// A committed admin edit or rebirth retires inputs; failed writes change nothing.
const store=require('../store.cjs'),progression=require('../progression.cjs');
const valid=value=>Number.isSafeInteger(value)&&value>=0;
function identity(role){
  const value={adminRevision:role.adminRevision??0,lifeEpoch:role.lifeEpoch??0,rounds:progression.cycle(role)[0]};
  if(!Object.values(value).every(valid))throw Error('角色战斗身份数据无效');
  return {...value,moduleRevision:require('../module-settings.cjs').snapshot().revision,fusionRevision:role.innerFusion?.revision??0};
}
function capture(ids){
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>!Number.isSafeInteger(Number(id))||Number(id)<=0))throw Error('战斗角色列表无效');
  return Object.fromEntries([...new Set(ids.map(String))].map(id=>[id,store.withRole(id,()=>identity(store.get()))]));
}
function matches(binding){
  if(!binding||typeof binding!=='object'||Array.isArray(binding)||!Object.keys(binding).length)return false;
  try{return Object.entries(binding).every(([id,saved])=>{
    if(!/^[1-9]\d*$/.test(id)||!saved||typeof saved!=='object'||Array.isArray(saved)||
      !['adminRevision','lifeEpoch','rounds'].every(key=>valid(saved[key])))return false;
    const current=store.withRole(id,()=>identity(store.get()));
    return Object.keys(current).every(key=>current[key]===saved[key]);
  });}catch{return false;}
}
module.exports={capture,matches};
