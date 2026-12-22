// Native reward rows use content seasons; ranking periods follow the local Beijing calendar.
const B = require('../config/battle-config.json').tables;
const inventory = require('../gameplay-inventory.cjs');
const season = () => require('./progression.cjs').season;
const day = 86400000, offset = 8 * 3600000;
const natural = n => Number.isSafeInteger(n) && n >= 0;
const object = o => o !== null && typeof o === 'object' && !Array.isArray(o);

function calendar(now) {
  const local = new Date(now + offset), y = local.getUTCFullYear(), m = local.getUTCMonth();
  // The original help specifies 00:01 for weekly and monthly reward resets.
  const rewardDay = new Date(now + offset - 60000);
  const month = rewardDay.getUTCFullYear() * 12 + rewardDay.getUTCMonth();
  return {week: Math.floor((now + offset - 60000 - 4 * day) / (7 * day)), month,
    monthEnd: Date.UTC(Math.floor(month / 12), month % 12 + 1, 1) - offset + 60000,
    quarter: y * 4 + Math.floor(m / 3), quarterEnd: Date.UTC(y, m - m % 3 + 3, 1) - offset};
}

function validQuarter(q) {
  return object(q) && natural(q.score) && Number.isSafeInteger(q.season) && q.season > 0 &&
    (q.award === undefined || q.award === 0 || B.rogue_rank[q.award]?.season === q.season) &&
    (q.claimed === undefined || q.claimed === true && q.award > 0);
}
function ledger(role, now) {
  if (role.rogueHonor !== undefined) {
    const h = role.rogueHonor;
    if (!object(h) || h.version !== 1 || typeof h.tutorialPaid !== 'boolean' ||
        !object(h.quarters) || !Object.entries(h.quarters).every(([key,q])=>/^\d+$/.test(key) && validQuarter(q)) ||
        !object(h.month) || !natural(h.month.key) || !natural(h.month.score) ||
        !Array.isArray(h.month.claimed) || !h.month.claimed.every(id=>B.rogue_reputation[id]) ||
        !object(h.week) || !natural(h.week.key) || typeof h.week.won !== 'boolean' || typeof h.week.claimed !== 'boolean')
      throw Object.assign(Error('无量奖励记录无效，已保留原存档'),{code:'ROGUE_HONOR_DATA'});
    return h;
  }
  const c = calendar(now);
  const h = {version:1, tutorialPaid:false, quarters:{}, month:{key:c.month,score:0,claimed:[]},
    week:{key:c.week,won:false,claimed:false}};
  // Before this ledger existed no reward handler could pay. Only dated records
  // can establish an open period. Truncated history cannot rebuild closed standings.
  const old = role.rogueRecords;
  if (old?.season === season()) {
    if (!object(old.best) || !Array.isArray(old.history))
      throw Object.assign(Error('无量历史记录无效，已保留原存档'),{code:'ROGUE_HONOR_DATA'});
    for (const e of [...Object.values(old.best || {}), ...(old.history || [])]) {
      if (!natural(e?.endedAt) || e.endedAt > now || !natural(e.score)) continue;
      const past = calendar(e.endedAt);
      if (past.quarter === c.quarter) putScore(h,c.quarter,e.score);
      if (past.month === c.month) h.month.score = Math.max(h.month.score,e.score);
      if (past.week === c.week && e.win && e.levelId > 1) h.week.won = true;
    }
  }
  return h;
}
function open(role,now) {
  const h = ledger(role,now), c = calendar(now);
  if (c.month < h.month.key || c.week < h.week.key) throw Error('无量奖励时间早于存档');
  if (c.month > h.month.key) h.month = {key:c.month,score:0,claimed:[]};
  if (c.week > h.week.key) h.week = {key:c.week,won:false,claimed:false};
  return h;
}
function putScore(h,key,score) {
  const q = h.quarters[key] ||= {season:season(),score:0};
  if (q.award !== undefined) throw Error('此季度已经结算');
  q.score = Math.max(q.score,score);
}
function grant(role,text,rankTitle) {
  const rows = String(text).split('|').map(s=>s.split(',').map(Number));
  const result = {};
  for (const [id,n] of rows) {
    if (!B.item[id] || !Number.isSafeInteger(n) || n <= 0) throw Error('无量奖励配置无效');
    const item=B.item[id];
    if (rankTitle && item.Type===19 && item.Effect===28) {
      if (!B.player_title[item.Data1] || n!==1) throw Error('无量称号奖励配置无效');
      // This row shows the awarded title in the native reward dialog. Giving a
      // reusable token as well would let the same seasonal title outlive its expiry.
      if (rankTitle.until<=rankTitle.now) continue;
      role.titleObj ||= {};
      const old=role.titleObj[item.Data1];
      if (old!==undefined && !natural(old)) throw Error('无量奖励库存已满或无效');
      if (old===undefined || old>0 && old<rankTitle.until) role.titleObj[item.Data1]=rankTitle.until;
      rankTitle.titleID=item.Data1;
      rankTitle.expireTime=role.titleObj[item.Data1];
      result[id]=n;
      continue;
    }
    const balance = inventory.count(role,id);
    if (Object.hasOwn(role.itemObj,id) && !natural(role.itemObj[id]) ||
        !natural(balance) || !natural(balance+n) || inventory.canHold && !inventory.canHold(id,balance+n))
      throw Error('无量奖励库存已满或无效');
    inventory.change(role,id,n);
    result[id] = (result[id] || 0) + n;
  }
  return result;
}
function record(role,entry) {
  const c = calendar(entry.endedAt), h = role.rogueHonor = open(role,entry.endedAt);
  const before = tierView(h).rank;
  putScore(h,c.quarter,entry.score);
  h.month.score = Math.max(h.month.score,entry.score);
  const rank = tierView(h).rank;
  const result = rank > before ? {reputationLevelId:rank} : {};
  if (entry.win && entry.levelId > 1) h.week.won = true;
  if (entry.win && entry.levelId === 1 && !h.tutorialPaid) {
    result.tutorialReward = grant(role,B.rogue_level[1].reward.join(','));
    h.tutorialPaid = true;
  }
  return result;
}
function tierView(h) {
  const rows = Object.values(B.rogue_reputation).filter(r=>r.season <= season());
  const rank = rows.filter(r=>h.month.score >= r.reputation).at(-1)?.id || 0;
  const reward = Object.fromEntries(rows.map(r=>[r.id,h.month.claimed.includes(r.id)?1:h.month.score>=r.reputation?2:0]));
  return {reward,rank,weekReward:{[rank]:h.week.claimed?1:rank && h.week.won?2:0}};
}

// Freeze every entrant together in the role WAL, including ineligible accounts
// with award 0. Later account changes cannot change a settled award.
function freeze(store,now) {
  const c = calendar(now);
  return store.withGlobal(()=>{
    const roles = store.globalList({createdOnly:true}).map(row=>store.withRole(row.roleID,()=>store.get()));
    const pending = new Map(), closed = new Set(), undocumented = new Set(), migrate = [];
    for (const role of roles) {
      let h;
      try { h = ledger(role,now); }
      catch (err) {
        if (err.code === 'ROGUE_HONOR_DATA') return false;
        throw err;
      }
      if (!role.rogueHonor && Object.keys(h.quarters).length) migrate.push(role.roleID);
      // An older role can contain dated scores without a complete closed-period
      // ledger. Its partial history cannot define ranks for the other players.
      const old=role.rogueRecords;
      if (old && object(old.best) && Array.isArray(old.history)) {
        for (const e of [...Object.values(old.best),...old.history]) {
          if (!natural(e?.endedAt) || !natural(e.score) || !e.score) continue;
          const key=calendar(e.endedAt).quarter;
          if (key<c.quarter && !Object.hasOwn(h.quarters,key)) undocumented.add(String(key));
        }
      }
      for (const [key,q] of Object.entries(h.quarters)) {
        if (+key >= c.quarter) continue;
        if (q.award !== undefined) { closed.add(key); continue; }
        if (!pending.has(key)) pending.set(key,[]);
        pending.get(key).push({id:role.roleID,score:q.score,season:q.season});
      }
    }
    if (!migrate.length && !pending.size) return true;
    const accounts = new Map(require('../accounts.cjs').list(true).map(a=>[String(a.roleID),a]));
    if ([...accounts.values()].some(a=>!validEligibility(a.rogueEligibility))) return false;
    const changes = [];
    for (const [key,entries] of pending) {
      if (undocumented.has(key)) continue;
      entries.sort((a,b)=>b.score-a.score || Number(a.id)-Number(b.id));
      let previous = -1, rank = 0, position = 0;
      for (const entry of entries) {
        let award = 0;
        if (!closed.has(key) && entry.score > 0 && eligibleAtClose(accounts.get(String(entry.id)),+key)) {
          position++;
          if (entry.score !== previous) rank = position;
          previous = entry.score;
          award = Object.values(B.rogue_rank).find(r=>r.season===entry.season && rank>=r.rank[0] && rank<=r.rank[1])?.id || 0;
        }
        changes.push({key,id:entry.id,award});
      }
    }
    if (!migrate.length && !changes.length) return true;
    store.updateMany([...new Set([...migrate,...changes.map(x=>x.id)])], drafts=>{
      for (const id of migrate) drafts[id].rogueHonor = ledger(drafts[id],now);
      for (const {key,id,award} of changes) drafts[id].rogueHonor.quarters[key].award = award;
    });
    return true;
  });
}
// Each quarter needs only the state before its first change. Later account
// changes cannot retroactively remove or promote a previous quarter's winner.
function eligibleAtClose(account,key) {
  if (!account) return false;
  const changes=account.rogueEligibility || {};
  const next=Object.keys(changes).map(Number).filter(k=>k>key).sort((a,b)=>a-b)[0];
  return next===undefined ? account.enabled && !account.removed : changes[next];
}
function validEligibility(changes) {
  return changes===undefined || object(changes) && Object.entries(changes).every(([k,b])=>/^\d+$/.test(k) && typeof b==='boolean');
}
function pendingAwards(h) {
  return Object.entries(h.quarters).filter(([,q])=>q.award > 0 && !q.claimed)
    .map(([key,q])=>({...B.rogue_rank[q.award],localQuarter:Number(key)}));
}
function loginProjection(role,now) {
  try { return {reputationLevelId:tierView(open(role,now)).rank}; }
  catch { return {}; } // Keep unrelated login available if this ledger needs repair.
}
function expireRankTitles(role,now) {
  if (role.rogueHonor?.version!==1 || !object(role.rogueHonor.quarters)) return;
  for (const row of Object.values(role.rogueHonor.quarters)) {
    const t=row?.titleID, expiry=row?.expireTime;
    if (row?.claimed===true && natural(expiry) && expiry>1 && expiry<=now && role.titleObj?.[t]===expiry &&
        B.rogue_rank[row.award]?.drop.split('|').some(pair=>{
          const item=B.item[pair.split(',')[0]];
          return item?.Type===19 && item.Effect===28 && item.Data1===t;
        })) {
      delete role.titleObj[t];
      if (role.titleObj.e===t) role.titleObj.e=0;
      if (role.equipTitle===t) role.equipTitle=0;
    }
  }
}
function unpaidTutorial(role,now) {
  const old=role.rogueRecords;
  if (role.rogueHonor?.tutorialPaid || !old || !object(old.best) || !Array.isArray(old.history)) return false;
  return [old.best[1],...old.history].some(r=>r?.levelId===1 && r.win===true &&
    natural(r.endedAt) && r.endedAt>0 && r.endedAt<=now);
}
function restoreTutorial(store,role) {
  const now=Date.now();
  if (!unpaidTutorial(role,now)) return {};
  let reward;
  store.update(r=>{
    if (!unpaidTutorial(r,now)) return;
    const h=r.rogueHonor=open(r,now);
    reward=grant(r,B.rogue_level[1].reward.join(','));
    h.tutorialPaid=true;
  });
  return reward ? {tutorialReward:reward} : {};
}
function claim(method,p,role,now) {
  const c = calendar(now), h = role.rogueHonor = open(role,now), v = tierView(h);
  let prize,rankTitle,quarter;
  if (method === 'rgHonorWeekReward' && p.localWeek === c.week && v.weekReward[v.rank] === 2) {
    prize = B.rogue_reputation[v.rank].task_reward;
    h.week.claimed = true;
  } else if (method === 'rgHonorLvReward' && p.localMonth === c.month && v.reward[p.id] === 2) {
    const r = B.rogue_reputation[p.id];
    prize = r.shift>0 && season()>=r.shift ? r.reward2 : r.reward;
    h.month.claimed.push(r.id);
  } else if (method === 'rgHonorRankReward' && Number.isSafeInteger(p.localQuarter) && p.localQuarter < c.quarter) {
    const q = h.quarters[p.localQuarter];
    if (q?.award > 0 && !q.claimed && q.season === p.seasonId) {
      prize = B.rogue_rank[q.award].drop;
      q.claimed = true;
      quarter=q;
      const endKey=p.localQuarter+2;
      rankTitle={now,until:Date.UTC(Math.floor(endKey/4),endKey%4*3,1)-offset};
    }
  }
  if (!prize) throw Error('无量奖励本期不可领取');
  const rewardArray=grant(role,prize,rankTitle);
  let title;
  if (rankTitle?.titleID) {
    title={titleID:rankTitle.titleID,expireTime:rankTitle.expireTime};
    Object.assign(quarter,title);
  }
  return {eRet:1,rewardArray,...tierView(h),...title};
}
module.exports={calendar,ledger,open,record,tierView,freeze,pendingAwards,claim,loginProjection,restoreTutorial,expireRankTitles,validEligibility};
