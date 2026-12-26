'use strict';
// Native RoleControlUI / SkillHealmpUI animate a local curmp counter. The
// end packet still contains the starting MP. Only the server knows elapsed time.
const store=require('./store.cjs');
const rules=require('./training-rules.cjs');
const B=require('./config/battle-config.json').tables;
const {integer}=require('./consumable-quantity.cjs');
const {isDeepStrictEqual}=require('node:util');
const sessions=require('./session.cjs');
const pending=new WeakMap();
const vitals=e=>[e.hp.remaining,e.hp.limit,e.hp.finalValue,e.mp.remaining,e.mp.limit];

function eligible(role) {
  return role.baseValueAy[31]>0 && !require('./onhook.cjs').owner(role) &&
    Object.keys(role.skillMap).filter(id=>B.skill[id]?.Type===3 && role.skillMap[id]?.[0]>0).length>1;
}
function heal(scope,entity,after) {
  if (!Array.isArray(after) || after.length!==5 || !after.every(n=>Number.isFinite(n)&&n>=0))
    return {eRet:2};
  const [hp,limit,max,mp]=vitals(entity);
  // The original packet has no action field. Only regenerate() can raise
  // the injury limit. Neither action may grant a new maximum or free MP.
  if (!(mp>0)) return {eRet:2};
  if (after[1]>limit && limit<max) entity.regenerate();
  else if (hp<limit) entity.breathe();
  else return {eRet:2};
  const expected=vitals(entity);
  if (expected.some((n,i)=>n!==after[i])) return {eRet:2};
  store.update(next=>{
    next.baseValueAy[27]=expected[0];
    next.baseValueAy[28]=expected[1];
    next.baseValueAy[29]=expected[3];
  });
  pending.delete(scope);
  return {eRet:1};
}
function begin(role,e,p,now,scope) {
  if (!scope) return {eRet:0,localUnsupported:true,message:'请重新登录角色后回气'};
  const flag=p.flag===undefined?0:integer(p.flag);
  if (!(e.mp.limit>e.mp.remaining) || ![0,1].includes(flag) ||
      flag===1 && !B.bedlevel[role.marryObj?.bedLevel]?.capacity)
    return {eRet:0,localUnsupported:true,message:'请检查床铺和当前内力'};
  if (role.recoverStartTS!==undefined && !Number.isSafeInteger(role.recoverStartTS))
    return {eRet:0,localUnsupported:true,message:'回气记录异常，已保留原数据'};
  // The start timestamp is the native request identity. Keep only a live
  // session in memory. This short action is not an offline training job.
  const start=Math.max(now,(pending.get(scope)?.start||0)+1);
  const entry={start,flag,life:role.lifeEpoch,admin:role.adminRevision,
    initial:vitals(e),buffs:rules.buffsAtStart(role,now),profile:rules.profile(role,flag,now,e)};
  store.update(next=>{next.recoverStartTS=start;});
  pending.set(scope,entry);
  return {eRet:1,serverTime:start};
}
function end(role,e,p,now,scope) {
  const t=pending.get(scope);
  // The HP panels can also close through EndRecoverMP with no MP session.
  // The native close handler reads these timers even on a refused request.
  const refused=()=>({eRet:2,...rules.remaining(role,now)});
  if (!t || t.start!==role.recoverStartTS || t.start!==p.bTime ||
      t.life!==role.lifeEpoch || t.admin!==role.adminRevision ||
      t.flag!==integer(p.flag??0) || p.curMp!==e.mp.remaining || p.mplmt!==e.mp.limit ||
      !isDeepStrictEqual(t.initial,vitals(e)) || !isDeepStrictEqual(t.buffs,rules.buffsAtStart(role,now)))
    return refused();
  const gap=e.mp.limit-e.mp.remaining;
  const result=rules.recover(t.profile,t.buffs,Math.max(0,(now-t.start)/1000),gap);
  if (!result) return refused();
  const saved=store.update(next=>{
    next.baseValueAy[29]=Math.min(e.mp.limit,e.mp.remaining+result.gain);
    rules.consume(next,t.buffs,result.seconds);
    delete next.recoverStartTS;
  });
  pending.delete(scope);
  return {eRet:1,...rules.remaining(saved,now)};
}
function rpc(method,p) {
  const role=store.get();
  if (!eligible(role)) {
    if (method==='BeginRecoverMP') return {eRet:0,localUnsupported:true,message:'请检查饱食、内功和挂机状态'};
    return {eRet:2,...rules.remaining(role)};
  }
  const entity=require('./battle-runtime.cjs').player(role);
  const scope=sessions.scope(p.localSession,role.roleID);
  if (method==='playerCure') return heal(scope,entity,p.attArr);
  if (method==='BeginRecoverMP') return begin(role,entity,p,Date.now(),scope);
  if (method==='EndRecoverMP') return end(role,entity,p,Date.now(),scope);
}
function restore(role,localTradeKey,result) {
  const b=role.baseValueAy;
  return {...(result?.genguTime===undefined?rules.remaining(role):{}),...result,localTradeKey,
    localRecovery:{hp:b[27],hplimit:b[28],mp:b[29]}};
}
module.exports={rpc,restore};
