'use strict';
const crypto = require('node:crypto');
const store = require('./store.cjs');
const hook = require('./onhook.cjs');
const growth = require('./skill-growth.cjs');
const B = require('./config/battle-config.json').tables;
const C = require('./config/constants.json');
const inventory = require('./gameplay-inventory.cjs');
const pill = B.item[7602];
const fail = message => ({eRet:0,localUnsupported:true,message});
const methods = new Set(['OnHookBreak','OnCheckBreak','useItemAddition','beginHookBreakList','onQueueCheckBreak',
  'getHookBreakList','stopBreaklist','removeBreakQueue','addBreakQueue',
  'goldBreakCurrentSkill','goldBreakAllSkill','onBatchBreakByGold']);

function entry(role,id,level,num=0) {
  const skill = B.skill[id], row = role.skillMap[id];
  if (!Number.isSafeInteger(id) || !skill || !row || row[0] !== level ||
      !Number.isSafeInteger(row[2]) || row[2]<0 || !growth.required(id,level,row[2]) ||
      growth.replaced(skill,B.skill,role.skillMap)) throw Error('武学尚未到突破关卡或记录已变化');

  // SkillUpgradeModel.calBreakTime and reqBatchBreak use the next gate,
  // including when an older save has already advanced past that level.
  const gate = row[2]<99 ? 99 : row[2]+10;
  const point = role.veinObj?.[1]?.[4004] || 0;
  const reduction = point>0 ? B.acupoint[4004].effect[point] : 0;
  const duration = Math.round(B.level[gate]?.Time*(1-reduction/100)*60000);
  if (!Number.isSafeInteger(duration) || duration<=0) throw Error('无法确认该武学的突破时间');
  if (!Number.isSafeInteger(num) || num<0 || pill.Effect!==36 || pill.Data1!==10 ||
      num*pill.Data1 > 100-B.level[gate].Success) throw Error('水晶御灵丹数量无效');
  return {id,lv:level,bl:gate,num,duration};
}

// QueueRender and text 7387: only guaranteed breakthroughs enter the
// queue. A pending row spends nothing until its turn starts. Reconcile
// offline starts on the next request, in the same transaction as settlement.
function guaranteed(row) {
  return B.level[row.bl].Success + row.num*pill.Data1 === 100;
}
function fundQueue(role,s,now) {
  if (!s.rows.every(guaranteed)) throw Error('只有成功率达到100%的武学可以进入突破队列');
  const pending=s.rows.filter(row=>!row.paid && !row.accelerated);
  const needed=pending.reduce((sum,row)=>sum+row.num,0);
  if (needed && !inventory.canPay(role,{7602:needed})) throw Error('水晶御灵丹不足');
  const {index}=timeline(s,now);
  for (const row of s.rows.slice(0,index+1)) {
    if (row.paid || row.accelerated) continue;
    if (!inventory.pay(role,[[7602,row.num]])) throw Error('水晶御灵丹不足');
    row.paid=true;
  }
}
function refund(role,row) {
  if (!row.paid) return;
  const balance=Object.hasOwn(role.itemObj,7602)?role.itemObj[7602]:0;
  if (!Number.isSafeInteger(balance) || balance<0 || !Number.isSafeInteger(balance+row.num))
    throw Error('水晶御灵丹库存异常');
  inventory.change(role,7602,row.num);
  row.paid=false;
}

function validate(role,session) {
  if (session?.version!==1 || !['single','queue'].includes(session.mode) ||
      !Number.isSafeInteger(session.beginTime) || typeof session.id!=='string' ||
      !Array.isArray(session.rows) || !session.rows.length || session.rows.length>C[287] ||
      session.mode==='single' && session.rows.length!==1 ||
      new Set(session.rows.map(row=>row.id)).size!==session.rows.length)
    throw Error('突破记录无效，原记录已保留');
  for (const row of session.rows) {
    if (!Number.isSafeInteger(row.duration) || row.duration<0 || !row.duration && !row.accelerated ||
        !Number.isSafeInteger(row.num) || row.paid!==undefined && typeof row.paid!=='boolean' ||
        row.accelerated!==undefined && typeof row.accelerated!=='boolean' ||
        row.accelerated && row.paid || session.mode==='queue' && !guaranteed(row) ||
        entry(role,row.id,row.lv,row.num).bl!==row.bl) throw Error('突破记录已变化');
  }
}

function timeline(session,now) {
  let start=session.beginTime,index=0;
  const rows=session.rows;
  while (index<rows.length && now>=start+rows[index].duration) start+=rows[index++].duration;
  const current=rows[index] || rows.at(-1);
  const end=session.beginTime+rows.reduce((n,row)=>n+row.duration,0);
  return {current,index,done:index===rows.length,start,end};
}

function state(role,now=Date.now()) {
  const s=role.skillBreak;
  validate(role,s);
  const {current,index,done,start,end}=timeline(s,now);
  const needTime=Math.max(0,Math.ceil((end-now)/1000));
  const info={localBreakID:s.id,beginTime:s.beginTime,serverTime:now,needTime,skillID:current.id,
    skillLevel:current.bl,Addition:0,itemAddition:current.num*pill.Data1,friendName:'',otherNameObj:{},wookState:0};
  if (s.mode==='queue') info.qr={
    // AddBreakRateUI subtracts costArr from the current inventory. Paid
    // rows already appear in the native done list and reserve no pills.
    q:s.rows.map(({id,lv,num,paid,accelerated})=>({id,lv,num:paid||accelerated?0:num})),qcs:current.id,qt:1,
    qfs:s.rows.slice(0,index).map(row=>row.id),f:done?1:0,
    bt:s.beginTime,cbt:start,serverTime:now,snt:needTime,
    cnt:done?0:Math.ceil((start+current.duration-now)/1000),
  };
  return info;
}

function finish(role,rows,usedTime,success=true) {
  if (success) for (const row of rows) role.skillMap[row.id][2]=row.bl;
  const b=role.baseValueAy;
  return {eRet:success?1:0,localBreakID:null,finish:1,usedTime,
    hg:b[31],gTime:b[36],hgtimes:b[42],roleGold:role.curGold,
    skills:rows.map(({id,bl})=>({id,bl,spArray:{}}))};
}

function pay(role,gold) {
  if (!Number.isSafeInteger(gold) || gold<=0 || !Number.isSafeInteger(role.curGold) || role.curGold<gold)
    throw Error('金条不足或余额无效');
  role.curGold-=gold;
}

function begin(role,method,p,now) {
  if (hook.owner(role)) throw Error('请先结束当前挂机');
  if (!(role.baseValueAy[31]>0)) throw Error('饱食度不足');
  const single=method==='OnHookBreak', batch=method==='onBatchBreakByGold';
  if (single && p.onHookOperate!==1 || !single && !batch && p.type!==1)
    throw Error('仅支持普通突破');
  const list=single?[{id:p.skillID,lv:p.skillLevel}]:p.skills;
  if (!Array.isArray(list) || !list.length || !batch && list.length>C[287])
    throw Error('突破数量无效');
  const rows=list.map(row=>batch ? entry(role,row,role.skillMap[row]?.[0]) : entry(role,row.id,row.lv,row.num));
  if (new Set(rows.map(row=>row.id)).size!==rows.length) throw Error('突破队列存在重复武学');
  if (batch) {
    const gold=rows.reduce((sum,row)=>sum+C[39]*row.bl+1,0);
    if (p.gold!==gold) throw Error('突破费用已变化');
    pay(role,gold);
    return finish(role,rows,0);
  }
  role.skillBreak={version:1,id:crypto.randomUUID(),mode:single?'single':'queue',beginTime:now,rows};
  if (!single) fundQueue(role,role.skillBreak,now);
  return {eRet:single?4:1,operate:1,...state(role,now)};
}

function execute(role,method,p,now) {
  if (p.roleID!==undefined && Number(p.roleID)!==role.roleID) throw Error('角色不匹配');
  if (method==='beginHookBreakList'||method==='onBatchBreakByGold'||method==='OnHookBreak'&&p.onHookOperate===1)
    return begin(role,method,p,now);
  const s=role.skillBreak;
  if (!s || s.id!==p.localBreakID) throw Error('突破已结束或已切换，请重新读档');
  validate(role,s);
  const {current,index,done,start,end}=timeline(s,now);
  if (s.mode==='single') {
    if (method==='OnHookBreak' && p.onHookOperate===2 && p.skillID===current.id && p.skillLevel===current.bl) {
      delete role.skillBreak;
      return {eRet:1,operate:2,skillID:current.id,skillLevel:current.bl,needTime:0,localBreakID:null};
    }
    if (method==='useItemAddition') {
      if (done || !Number.isSafeInteger(p.count) || p.count<1) throw Error('突破时间或用药数量无效');
      entry(role,current.id,current.lv,current.num+p.count);
      if (!inventory.pay(role,[[7602,p.count]])) throw Error('水晶御灵丹不足');
      current.num+=p.count;
      current.paid=true;
      s.id=crypto.randomUUID();
      return {eRet:1,itemAddition:p.count*pill.Data1,localBreakID:s.id};
    }
    if (method!=='OnCheckBreak') throw Error('当前没有突破队列');
    const instant=!done && p.flag===1;
    if (!done && !instant) return {eRet:2,operate:1,...state(role,now)};
    if (instant) {
      pay(role,(current.bl+1)*C[39]);
      refund(role,current);
    }
    const chance=B.level[current.bl].Success+current.num*pill.Data1;
    if (!Number.isFinite(chance) || chance<0 || chance>100) throw Error('突破成功率无效');
    delete role.skillBreak;
    return {...finish(role,s.rows,Math.min(now,end)-s.beginTime,instant || crypto.randomInt(100)<chance),
      skillID:current.id,skillLevel:current.bl,specialArr:{}};
  }
  if (p.type!==undefined && p.type!==1) throw Error('当前没有双修突破');
  if (method==='getHookBreakList') {
    fundQueue(role,s,now);
    return {eRet:1,...state(role,now)};
  }
  if (method==='onQueueCheckBreak') {
    if (!done) throw Error('请等待队列突破完成');
    fundQueue(role,s,now);
    delete role.skillBreak;
    return finish(role,s.rows,end-s.beginTime);
  }
  if (method==='stopBreaklist') {
    if (index && !done && !current.paid && !inventory.pay(role,[[7602,current.num]])) throw Error('水晶御灵丹不足');
    // Completed rows must still go through the original result callback.
    if (!index) {
      delete role.skillBreak;
      return {eRet:1,localBreakID:null,qr:{f:0}};
    }
    s.rows.length=index;
  } else if (done) throw Error('队列已结束，请先领取突破结果');
  else if (method==='addBreakQueue') {
    if (s.rows.length>=C[287] || s.rows.some(row=>row.id===p.skillId)) throw Error('队列已满或武学重复');
    s.rows.push(entry(role,p.skillId,p.skillLv,p.num));
  } else if (method==='removeBreakQueue') {
    const i=s.rows.findIndex(row=>row.id===p.skillId);
    if (i<=index) throw Error('只能移除尚未开始的武学');
    s.rows.splice(i,1);
  } else if (method==='goldBreakCurrentSkill'||method==='goldBreakAllSkill') {
    const all=method==='goldBreakAllSkill';
    if (!all && current.id!==p.skillId) throw Error('当前武学已变化');
    // BreakQueueUI quotes level + 1 for each unfinished skill.
    const rows=s.rows.slice(index,all?undefined:index+1);
    pay(role,rows.reduce((gold,row)=>gold+row.lv+1,0));
    for (const row of rows) {
      refund(role,row);
      row.accelerated=true;
      row.duration=0;
    }
    current.duration=Math.max(0,now-start);
  } else throw Error('当前正在队列突破');
  fundQueue(role,s,now);
  s.id=crypto.randomUUID();
  return {eRet:1,...state(role,now),roleGold:role.curGold};
}

function rpc(method,p={}) {
  if (!methods.has(method)) return null;
  try {
    const now=Date.now(),role=store.get();
    if (method==='OnCheckBreak' && p.flag!==1 && role.skillBreak?.mode==='single' &&
        state(role,now).needTime>0) return execute(role,method,p,now);
    if (method==='getHookBreakList' && role.skillBreak?.mode==='queue') {
      const s=role.skillBreak;
      const {index}=timeline(s,now);
      if (s.rows.slice(0,index+1).every(row=>row.paid||row.accelerated)) return execute(role,method,p,now);
    }
    let result;
    store.update(draft=>{result=execute(draft,method,p,now);});
    return result;
  } catch(error) {return fail(error.message);}
}
module.exports={rpc,state};
