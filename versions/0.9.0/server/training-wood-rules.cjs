// Original MuzhuangIngUI.updatePotExp, using SkillTable.getMyRoleArtLv's
// existing server equivalent. Partner bonuses and surprises remain separate.
const B=require('./config/battle-config.json').tables;
const vip=require('./training-vip.cjs');
const {randomUUID,createHash}=require('node:crypto');
function sessionID(session,roleID,adminRevision=0){
  if(!Number.isSafeInteger(Number(roleID))||Number(roleID)<1)throw Error('打桩角色身份无效');
  if(!Number.isSafeInteger(adminRevision)||adminRevision<0)throw Error('打桩角色管理版本无效');
  const nonce=typeof session?.sessionID==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.sessionID)?session.sessionID:null;
  // Legacy sessions have no nonce. Their persisted contents are immutable while
  // active; derive a stable identity without changing their tier or expiry, even
  // when a damaged record cannot be settled and can only be cancelled.
  const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
  // Full administrative role copies may duplicate even a new UUID. Scope the
  // public identity to role ID and administrative revision (copy increments it),
  // never the ordinary save revision. Repeated copies cannot revive an old ID.
  return (nonce?'wood-':'legacy-')+createHash('sha256').update(JSON.stringify(stable({roleID:Number(roleID),adminRevision,session:nonce||session}))).digest('hex');
}
function wood(tier){
  const row=B.wood[tier];
  if(![1,2].includes(tier)||!row||!Number.isFinite(row.Hp)||row.Hp<=0||
    ![row.exp,row.Potential].every(value=>Number.isFinite(value)&&value>=0))throw Error('打桩木桩档位配置无效');
  return row;
}
function snapshot(role,beginTime=Date.now()){
  const woodTier=vip.active(role,beginTime)?2:1;
  return {sessionID:randomUUID(),woodRule:'cycle-end-v1',woodTier,monthCardEndAtStart:vip.endTime(role),maxTime:wood(woodTier).Hp*2};
}
function tier(session){
  if(Object.hasOwn(session,'woodTier')){wood(session.woodTier);return session.woodTier;}
  // Old releases stored the selected wood's full lifetime, but no VIP flag.
  // A later month card must not retrospectively upgrade that existing wood.
  const result=[1,2].find(value=>wood(value).Hp*2===session.maxTime);
  if(!result)throw Error('旧打桩记录缺少可确认的木桩档位');
  return result;
}
function state(role,session){
  if(!Number.isFinite(session.beginTime)||!Number.isFinite(session.maxTime)||session.maxTime<0)throw Error('打桩时间记录无效');
  const woodTier=tier(session),factor=B.level[require('./martial-evaluation.cjs').artLevel(role)]?.Potential;
  if(!Number.isFinite(factor))throw Error('打桩武学评级配置不存在');
  const rule=Object.hasOwn(session,'woodRule')?session.woodRule:'legacy-start-tier';
  if(!['cycle-end-v1','legacy-start-tier'].includes(rule))throw Error('打桩结算规则版本不受支持');
  const monthCardEndAtStart=rule==='cycle-end-v1'?session.monthCardEndAtStart:0;
  if(!Number.isFinite(monthCardEndAtStart)||monthCardEndAtStart<0)throw Error('打桩月卡期限记录无效');
  return {version:1,sessionID:sessionID(session,role.roleID,role.adminRevision),rule,woodTier,beginTime:session.beginTime,maxTime:session.maxTime,
    monthCardEndAtStart,factor,normal:{exp:wood(1).exp,potential:wood(1).Potential},vip:{exp:wood(2).exp,potential:wood(2).Potential}};
}
function timelineRewards(view,seconds){
  const cycles=Math.floor(Math.max(0,Math.min(view.maxTime,seconds))/5);
  // User-approved server compatibility rule: a completed five-second period
  // uses VIP rates only when its END is strictly before captured expiry.
  const vipCycles=view.woodTier===2?(view.rule==='legacy-start-tier'?cycles:Math.min(cycles,Math.max(0,Math.ceil((view.monthCardEndAtStart-view.beginTime)/5000)-1))):0;
  const normalCycles=cycles-vipCycles;
  return {exp:Math.floor((normalCycles*view.normal.exp+vipCycles*view.vip.exp)*view.factor),
    potential:Math.floor((normalCycles*view.normal.potential+vipCycles*view.vip.potential)*view.factor)};
}
function rewards(role,seconds,wood){
  const level=require('./martial-evaluation.cjs').artLevel(role),factor=B.level[level]?.Potential;
  if(!Number.isFinite(factor))throw Error('打桩武学评级配置不存在');
  const cycles=Math.floor(Math.max(0,seconds)/5);
  return {exp:Math.floor(cycles*wood.exp*factor),potential:Math.floor(cycles*wood.Potential*factor)};
}
module.exports={rewards,wood,snapshot,tier,state,timelineRewards,sessionID};
