const {B,windowFor} = require('./shop-catalog.cjs');
const tiers = Object.values(B.pass_level).sort((a,b)=>a.id-b.id);
const scoreSale = Object.values(B.pass_liveness).find(row=>row.type===4);
function state(role,window) {
  const current = role.shopPass;
  if (current === undefined) return {start:window.start,points:0,tier:1,claims:{}};
  if (!current || !Number.isSafeInteger(current.start) || !Number.isSafeInteger(current.points) || current.points < 0 ||
      !B.pass_level[current.tier] || !current.claims || typeof current.claims !== 'object' || Array.isArray(current.claims) ||
      Object.entries(current.claims).some(([id,tier])=>!B.pass_award[id] || !Number.isInteger(tier) || tier<1 || tier>current.tier))
    throw Error('现有通行证记录无效');
  return current.start===window.start ? current : {start:window.start,points:0,tier:1,claims:{}};
}
function details(role,now) {
  const window=windowFor(6,now);
  if (!window?.open) throw Error('通行证活动已结束');
  const saved=state(role,window);
  return {etime:window.end,passCard:{p:saved.tier,n:saved.points,award:saved.claims},
    goldArr:tiers.map(row=>row.price),
    passObj:Object.values(B.pass_award).map(row=>[row.id,row.liveness,...tiers.map(t=>row['award'+t.award])])};
}
function add(role,window,points) {
  const saved=state(role,window);
  if (!Number.isSafeInteger(points)||points<0||!Number.isSafeInteger(saved.points+points)) throw Error('通行证进度无效');
  saved.points+=points; role.shopPass=saved;
  return points;
}
function cleared(role,type,target,amount=1,now=Date.now()) {
  const window=windowFor(6,now);
  if (!window?.open) return 0;
  const rows=Object.values(B.pass_liveness).filter(row=>row.type===type && row.liveness>0 &&
    (type===3 ? row.parameter<=target : row.parameter===target));
  return rows.length ? add(role,window,Math.max(...rows.map(row=>row.liveness))*amount) : 0;
}
function trade(role,scope,id,n,now,move,grant) {
  const window=windowFor(6,now);
  if (!window?.open) throw Error('通行证活动已结束');
  const saved=state(role,window);
  if (scope==='pass-points') {
    move(role,1,-scoreSale.parameter*n);
    add(role,window,scoreSale.liveness*n);
    return {activeNum:role.shopPass.points,rewardArray:{6756:scoreSale.liveness*n}};
  }
  if (n!==1) throw Error('通行证请求数量无效');
  if (scope==='pass-tier') {
    if (!B.pass_level[id] || id<=saved.tier) throw Error('通行证档次无效');
    move(role,1,-tiers.filter(row=>row.id>saved.tier&&row.id<=id).reduce((sum,row)=>sum+row.price,0));
    saved.tier=id;role.shopPass=saved;
    return {pass_levelID:id};
  }
  const row=B.pass_award[id], claimed=saved.claims[id] || 0;
  if (!row || saved.points<row.liveness || claimed>=saved.tier) throw Error('未达领取条件或已经领取');
  const rewardArray=grant(role,tiers.filter(t=>t.id>claimed&&t.id<=saved.tier).map(t=>row['award'+t.award]),1);
  saved.claims[id]=saved.tier;role.shopPass=saved;
  return {awardArr:[id,saved.tier],rewardArray};
}
module.exports={details,trade,cleared,price:scoreSale.parameter};
