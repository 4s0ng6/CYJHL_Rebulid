// Evidence-backed subset of AchievementModel / achieve_list. Unsupported
// conditions never become completed just because a client asks for a reward.
const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const methods = new Set(['getAchieveData', 'receiveAchieveReward',
  'receiveAchieveRateReward', 'receiveAchieveSuitReward', 'getAchieveMark', 'setAchieveMark']);
const positiveID = value => (typeof value === 'number' || typeof value === 'string') &&
  /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const ids = values => Array.isArray(values) ? [...new Set(values.filter(positiveID).map(Number))].sort((a, b) => a - b) : [];
const merge = (...arrays) => ids(arrays.flat());
const fail = message => ({eRet: 0, localUnsupported: true, message});

function definition(row) {
  if (row['pre-require'] !== '0' || row.time !== '0') return null;
  // Original descriptions explicitly count every successful bookshop draw.
  // The persistent draws counter includes free, paid and ten-draw results;
  // the bounded display history is not a substitute for that counter.
  if (row.type === '5' && row.type1 === '10' && row.group === 11 && row.require === '0' && count(row.times) > 0)
    return {row, kind: 'bookDraws', target: row.times, key: '5_10'};
  if (row.times !== 1) return null;
  // TW collection entries are settled on ownership, including previously
  // acquired copies. The visible rank list never includes combat-only tricks.
  if(row.type==='3'&&row.reward==='0'){
    if(row.id>=2114&&row.id<=2119&&/^0\|[1-9]\d*$/.test(row.require)){
      const id=Number(row.require.split('|')[1]);
      if(row.type1==='2'&&B.fashionall[id]&&[8,9].includes(B.item[id]?.EquipType))
        return {row,kind:'fashion',id,target:1,automatic:true};
      if(row.type1==='3'&&B.mount[id])return {row,kind:'mount',id,target:1,automatic:true};
    }
    if(row.type1==='11'&&row.id>=2123&&row.id<=2147&&/^1\|\d+(,\d+)*$/.test(row.require)){
      const tricks=row.require.split('|')[1].split(',').map(Number);
      if(tricks.every(id=>B.skill_Trick[id]&&id>=12527&&id<=12551))
        return {row,kind:'knack',tricks,target:1,automatic:true};
    }
  }
  if(row.type==='5'&&row.type1==='7,1'&&row.reward==='0'&&B.achieve_suit[2].achieve.includes(row.id)&&
      B.npc[row.require]&&Object.values(B.Rogue_trunk).some(r=>r.type===7001&&r.npc.includes(Number(row.require))))
    return {row,kind:'painting',id:Number(row.require),target:1,automatic:true};
  // AchievementModel.getAcheivementPrg1 reads 5_28,1 as a set of defeated
  // NPC IDs; getPrg uses prefix 1 for any one and 0 for the complete list.
  // The current rows are ordinary solo opponents, never a multiplayer party.
  if (row.type === '5' && row.type1 === '28,1' && row.group === 17 &&
      /^[01]\|[1-9]\d*(?:,[1-9]\d*)*$/.test(row.require) && row.reward === '0') {
    const [mode, list] = row.require.split('|'), npcs = list.split(',').map(Number);
    if (new Set(npcs).size === npcs.length && npcs.every(id => B.npc[id] && B.npc[id].fightarray?.length === 0))
      return {row, kind: 'npcWins', npcs, target: mode === '0' ? npcs.length : 1, key: '5_28,1', automatic: true};
  }
  if (row.type === '1' && row.type1 === '13' && row.group === 11 && /^[1-9]\d*$/.test(row.require) && B.lh_level[row.require])
    return {row, kind: 'towerFloor', target: Number(row.require), key: '1_13'};
  // Original descriptions record the highest effective/comprehensive level
  // reached since achievements opened, without a life or day reset.
  if (row.type === '1' && ['1', '2'].includes(row.type1) && row.group === 10 && /^[1-9]\d*$/.test(row.require))
    return {row, kind: row.type1 === '1' ? 'effectiveLevel' : 'comprehensiveLevel', target: Number(row.require), key: `1_${row.type1}`};
  if (row.type === '1' && row.type1 === '3' && row.group === 10 && /^\d+$/.test(row.require))
    return {row, kind: 'experience', target: Number(row.require)};
  if (row.type === '1' && row.type1 === '5' && row.group === 10 && /^[01](?:\|[1-9],\d+)+$/.test(row.require)) {
    const [mode, ...pairs] = row.require.split('|');
    const skills = pairs.map(pair => pair.split(',').map(Number));
    // These native entries are one skill, or any one basic skill at the same
    // level. More complicated future conditions require their own evaluator.
    if ((skills.length === 1 || mode === '1') && new Set(skills.map(([, level]) => level)).size === 1)
      return {row, kind: 'skills', skills: skills.map(([id]) => id), target: skills[0][1]};
  }
  if (row.type === '3' && row.type1 === '5' && row.group === 5 && /^0\|\d+$/.test(row.require)) {
    const skin = Number(row.require.split('|')[1]);
    if (B.skillskin[skin] && row.reward === '0') return {row, kind: 'skin', skin, target: 1};
  }
  return null;
}
const definitions = Object.values(B.achieve_list).map(definition).filter(Boolean);
const supported = new Map(definitions.map(value => [value.row.id, value]));
const supportedGroups = new Set(definitions.map(def => def.row.group));
const pointGroups = new Set([...supportedGroups].flatMap(group => [group, B.achieve_group[group].type1]).filter(Boolean));
// Native AchievementTakarabako requires only earned group points and an
// unclaimed reward. A partially implemented group needs no extra completion
// gate. Native updateAchieveRateTips excludes item "0" (automatic title ranks).
const supportedRates = new Map(Object.values(B.achieve_rate).filter(row =>
  pointGroups.has(row.group) && row.item !== '0' && count(row.points) > 0,
).map(row => [row.id, row]));
function saved(role) {
  const data = role.achievements === undefined ? {version:1,highest:{experience:0,skills:{}},completed:[],claimed:[],rateClaimed:[]} : role.achievements;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
  if (!object(data) || data.version !== 1 || !object(data.highest) || !object(data.highest.skills) ||
      !nonnegative(data.highest.experience) ||
      ['bookDraws','towerFloor','effectiveLevel','comprehensiveLevel'].some(key => data.highest[key] !== undefined && !nonnegative(data.highest[key])) ||
      Object.entries(data.highest.skills).some(([id,value]) => !/^[1-9]$/.test(id) || !nonnegative(value)) ||
    ['completed','claimed','rateClaimed'].some(key => !Array.isArray(data[key]) || data[key].some(value => !positiveID(value))) ||
    data.npcWins !== undefined && (!Array.isArray(data.npcWins) || data.npcWins.some(value => !positiveID(value))) ||
    data.suitClaimed !== undefined && (!object(data.suitClaimed) ||
      Object.entries(data.suitClaimed).some(([id,list])=>!positiveID(id)||!Array.isArray(list)||list.some(v=>!positiveID(v)))))
    throw Error('成就领取记录版本或格式尚未支持，不能重置后再次领取');
  // Earlier version 1 ledgers predate some observed counters. Their
  // missing counters are zero; claim arrays must never be inferred as empty.
  const highest = data.highest;
  return {version: 1, highest: {experience: count(highest.experience),
    bookDraws: count(highest.bookDraws), towerFloor: count(highest.towerFloor),
    effectiveLevel: count(highest.effectiveLevel), comprehensiveLevel: count(highest.comprehensiveLevel),
    skills: Object.fromEntries(Array.from({length: 9}, (_, i) => [i + 1, count(highest.skills?.[i + 1])]))},
    ...(data.suitClaimed ? {suitClaimed:structuredClone(data.suitClaimed)} : {}),
    npcWins: ids(data.npcWins), completed: ids(data.completed), claimed: ids(data.claimed), rateClaimed: ids(data.rateClaimed)};
}
function progress(def, data, skins, role) {
  if(def.kind==='knack'){
    const bag=role.skillGrasp?.knackBag;
    return Number(Array.isArray(bag)&&def.tricks.some(id=>bag.includes(id)));
  }
  if(def.kind==='fashion'){
    const item=role.PlayerEquip?.[def.id];
    return Number(Array.isArray(item)&&item[0]===1&&count(item[1])>0);
  }
  // The native shop records 0, consumables record 1. Both mean owned.
  if(def.kind==='mount')return Number([0,1].includes(role.mountsObj?.[def.id]));
  if(def.kind==='painting')return Number(data.completed.includes(def.row.id));
  if (def.kind === 'experience') return data.highest.experience;
  if (def.kind === 'skills') return Math.max(...def.skills.map(id => data.highest.skills[id]));
  if (def.kind === 'npcWins') return def.npcs.filter(id => data.npcWins.includes(id)).length;
  if (def.key) return data.highest[def.kind];
  return skins[def.skin] ? 1 : 0;
}
function observe(role, previous, now = Date.now()) {
  const before = JSON.stringify(role.achievements);
  let old;
  try {old = saved(previous || {});}
  catch {
    // Unknown persisted history disables this feature, not all role writes.
    // Preserve its exact opaque value across snapshots, rebirth and transfers.
    role.achievements = structuredClone(previous.achievements);
    return before !== JSON.stringify(role.achievements);
  }
  // A newly malformed ledger with a readable previous value must roll back
  // the whole transaction rather than silently discarding claim protection.
  const data = saved(role);
  data.completed = merge(data.completed, old.completed);
  data.claimed = merge(data.claimed, old.claimed);
  data.rateClaimed = merge(data.rateClaimed, old.rateClaimed);
  for (const [id, thresholds] of Object.entries(old.suitClaimed || {})) {
    data.suitClaimed ||= {};
    data.suitClaimed[id] = merge(data.suitClaimed[id], thresholds);
  }
  // No life/day condition exists on these entries. Retain their distinct NPC
  // history with the same achievement ledger across authorized role resets.
  data.npcWins = merge(data.npcWins, old.npcWins);
  data.highest.experience = Math.max(data.highest.experience, old.highest.experience);
  for (const key of ['bookDraws', 'towerFloor', 'effectiveLevel', 'comprehensiveLevel']) data.highest[key] = Math.max(data.highest[key], old.highest[key]);
  for (let id = 1; id <= 9; id++) data.highest.skills[id] = Math.max(data.highest.skills[id], old.highest.skills[id]);
  for (const snapshot of [previous, role].filter(Boolean)) {
    data.highest.experience = Math.max(data.highest.experience, count(snapshot.baseValueAy?.[18]));
    data.highest.bookDraws = Math.max(data.highest.bookDraws, count(snapshot.bookshop?.draws));
    // towerRun.floor is the entered floor, not a completed floor. Only the
    // durable maximum written by a successful tower battle is evidence.
    const floor = count(snapshot.tower?.floor);
    if (B.lh_level[floor]) data.highest.towerFloor = Math.max(data.highest.towerFloor, floor);
    for (let id = 1; id <= 9; id++) data.highest.skills[id] = Math.max(data.highest.skills[id], count(snapshot.skillMap?.[id]?.[0]));
    if (Array.isArray(snapshot.baseValueAy) && snapshot.skillMap) {
      // Evaluate a single contemporaneous snapshot, never combine historic
      // skill maxima or trust the client's cached artLevel display value.
      // Incomplete legacy role projections cannot prove a new high water;
      // keep prior evidence without blocking unrelated role transactions.
      let ratings;
      try {ratings = require('./martial-evaluation.cjs').ratings(snapshot);} catch {}
      if (ratings) for (const key of ['effectiveLevel', 'comprehensiveLevel'])
        data.highest[key] = Math.max(data.highest[key], count(ratings[key]));
    }
    const skins = require('./skill-skins.cjs').state(snapshot).skinData;
    for (const def of definitions) if (def.row.opentime <= now && progress(def, data, skins, snapshot) >= def.target) {
      data.completed.push(def.row.id);
      // Native type 3 collection achievements are received automatically.
      if (def.kind === 'skin' || def.automatic) data.claimed.push(def.row.id);
    }
  }
  data.completed = ids(data.completed); data.claimed = ids(data.claimed);
  role.achievements = data;
  return before !== JSON.stringify(data);
}
function recordNpcWin(role, npcID, now = Date.now()) {
  // Only authoritative ordinary-battle settlement calls this event. Never
  // infer victories from client task flags, dead NPC maps or existing saves.
  const id = Number(npcID);
  if (!definitions.some(def => def.kind === 'npcWins' && def.row.opentime <= now && def.npcs.includes(id))) return false;
  let data;
  try {data = saved(role);} catch {return false;} // Preserve opaque future ledgers without blocking combat.
  if (data.npcWins.includes(id)) return false;
  data.npcWins.push(id); role.achievements = data;
  return true;
}
function recordPaintingWin(role,npcID,now=Date.now()){
  const def=definitions.find(d=>d.kind==='painting'&&d.id===npcID&&d.row.opentime<=now);
  if(!def)return;
  let data;
  try{data=saved(role);}catch{return;}
  if(!data.completed.includes(def.row.id))data.completed.push(def.row.id);
  role.achievements=data;
}
function points(data) {
  const result = Object.fromEntries([...pointGroups].map(group => [group, 0])), complete = new Set(data.completed);
  for (const id of data.claimed) {
    // Imported settled rows count even when the live condition is not implemented.
    // New claims still require a supported server-side evaluator.
    const row = B.achieve_list[id];
    if (!row || !complete.has(id)) continue;
    const parent = B.achieve_group[row.group].type1;
    result[row.group] = (result[row.group] || 0) + row.point;
    if (parent) result[parent] = (result[parent] || 0) + row.point;
  }
  return result;
}
function claimable(data) {
  return data.completed.filter(id => supported.has(id) && !data.claimed.includes(id) && supported.get(id).kind !== 'skin' && !supported.get(id).automatic);
}
function red(data) {
  const totals = points(data);
  return claimable(data).length > 0 || [...supportedRates.values()].some(row => totals[row.group] >= row.points && !data.rateClaimed.includes(row.id));
}
function rank(data) {
  const total = points(data)[1];
  return Object.values(B.achieve_rate).filter(row => row.group === 1 && row.points <= total)
    .sort((a, b) => b.points - a.points)[0]?.id || 0;
}
function unavailable(message) {
  return {...fail(message),groupPoints:{},rateIds:[],achieveIdArr:[],rd:[],taskData:{},srd:{}};
}
function view(role) {
  try {return readableView(role);} catch(error) {return unavailable(error.message);}
}
function readableView(role) {
  const data = saved(role), taskData = {'1_3': data.highest.experience};
  for (const def of definitions) {
    if (def.kind === 'skills') taskData[`1_5_${def.row.require}`] = progress(def, data, {});
    else if (def.kind === 'npcWins') taskData[def.key] = data.npcWins;
    else if (def.key) taskData[def.key] = progress(def, data, {});
  }
  const complete = new Set(data.completed), srd = {};
  for (const [id, thresholds] of Object.entries(data.suitClaimed || {})) {
    const suit = B.achieve_suit[id];
    if (!suit) continue;
    const received = new Set(ids(thresholds));
    srd[id] = suit.reward.split('&').map(row=>Number(row.split('|')[0])).filter(n=>received.has(n));
  }
  return {eRet: 1, groupPoints: points(data), rateIds: data.rateClaimed.filter(id => B.achieve_rate[id]),
    achieveIdArr: claimable(data), rd: data.claimed.filter(id => B.achieve_list[id] && complete.has(id)),
    taskData, srd};
}
function notification(before, after) {
  // This is also called after unrelated RPCs. An unreadable feature ledger
  // must not turn a committed trade into an HTTP error or a false reward note.
  try {return readableNotification(before,after);} catch {return null;}
}
function readableNotification(before, after) {
  const a = saved(before), b = saved(after), nIds = b.completed.filter(id => supported.has(id) && !a.completed.includes(id));
  if (!nIds.length && red(a) === red(b) && rank(a) === rank(b)) return null;
  return {red: red(b), nIds, achieveRateId: rank(b)};
}
function clientState(role) {
  try {
    const data = saved(role);
    return {...readableView(role), red: red(data), achieveRateId: rank(data)};
  } catch(error) {return {...unavailable(error.message),red:false,achieveRateId:0};}
}
function rewardPairs(text) {
  if (text === '0') return [];
  return String(text).split('|').map(value => {
    const pair = value.split(',');
    if (pair.length !== 2 || !pair.every(positiveID)) throw Error('成就奖励配置无效');
    const [id, n] = pair.map(Number);
    if (!B.item[id]) throw Error('成就奖励缺少原版物品配置');
    return [id, n];
  });
}
function grant(role, rows) {
  const totals = {};
  for (const row of rows) for (const [id, n] of rewardPairs(row)) {
    totals[id] = (totals[id] || 0) + n;
    if (!Number.isSafeInteger(totals[id]) || !inventory.canHold(id, inventory.count(role, id) + totals[id]))
      throw Error('领取后的物品数量超出有效范围');
  }
  const rewardArray = {}, equipObj = {};
  for (const [id, n] of Object.entries(totals)) {
    inventory.change(role, id, n);
    if (B.item[id].EquipType) equipObj[id] = [1, n, 0];
    else rewardArray[id] = n;
  }
  return {rewardArray, equipObj};
}
function claimSuit(p,role,store){
  const id=Number(p.suitId),index=Number(p.index),suit=B.achieve_suit[id];
  if(!positiveID(p.suitId)||!positiveID(p.index)||![2,241,242,243,244,245].includes(id)||
     !suit||suit.opentime>Date.now()||p.roleID!==undefined&&Number(p.roleID)!==role.roleID)
    return fail('成就套装或领取参数无效');
  const prize=suit.reward.split('&').map(line=>line.split('|')).find(([n])=>Number(n)===index);
  if(!prize||prize.length<2||!suit.achieve.every(i=>supported.get(i)?.automatic))return fail('成就套装奖励配置无效');
  let reward;
  try{store.update(r=>{
    observe(r);
    const data=r.achievements,earned=new Set(data.completed);
    if(suit.achieve.filter(i=>earned.has(i)).length<index)throw Error('成就套装尚未达成');
    const claimed=(data.suitClaimed||={})[id]||=[];
    if(claimed.includes(index))throw Error('成就套装奖励已领取');
    reward=grant(r,prize.slice(1));
    claimed.push(index);
  });}catch(error){return fail(error.message);}
  return {eRet:1,srd:{[id]:[index]},...reward};
}
function rpc(method, p = {}) {
  if (!methods.has(method)) return null;
  if (['getAchieveMark', 'setAchieveMark'].includes(method))
    return fail('原版成就标记缺少有效解锁条件与完整协议，暂未开放');
  const store = require('./store.cjs'), role = store.get();
  let changed;
  try {changed = observe(role);} catch(error) {return method === 'getAchieveData' ? unavailable(error.message) : fail(error.message);}
  if (method === 'getAchieveData') {
    if (changed) store.update(r => {observe(r);});
    const current = changed ? store.get() : role, data = saved(current);
    return {...view(current), note: {achievement: {red: red(data), nIds: [], achieveRateId: rank(data)}}};
  }
  if(method==='receiveAchieveSuitReward')return claimSuit(p,role,store);
  const data = role.achievements;
  if(method==='receiveAchieveReward'&&p.all!==undefined){
    if(!require('./content.cjs').localEdition)return fail('请选择原版成就或分组');
    if(p.all!==true||p.achieveId!==undefined||p.type!==undefined)return fail('成就领取参数无效');
    let reward={rewardArray:{},equipObj:{}},selected=[],rates=[];
    try{
      const draft=structuredClone(role);selected=claimable(draft.achievements);
      draft.achievements.claimed.push(...selected);
      const totals=points(draft.achievements);
      rates=[...supportedRates.values()].filter(row=>totals[row.group]>=row.points&&!draft.achievements.rateClaimed.includes(row.id));
      if(selected.length||rates.length||changed)store.update(r=>{
        observe(r);
        reward=grant(r,[...selected.map(id=>supported.get(id).row.reward),...rates.map(row=>row.item)]);
        r.achievements.claimed.push(...selected);r.achievements.rateClaimed.push(...rates.map(row=>row.id));
      });
    }catch(error){return fail(error.message);}
    return {eRet:1,achieveIdArr:selected,rateIds:rates.map(row=>row.id),groupPoints:points(saved(store.get())),...reward};
  }
  if (method === 'receiveAchieveRateReward') {
    const row = positiveID(p.rateId) && supportedRates.get(Number(p.rateId));
    if (!row || data.rateClaimed.includes(row.id) || (points(data)[row.group] ?? 0) < row.points)
      return fail('成就进度奖励尚未达成、已领取或不在当前支持范围');
    let reward;
    try {
      store.update(r => {observe(r); reward = grant(r, [row.item]); r.achievements.rateClaimed.push(row.id);});
    } catch (error) {return fail(error.message);}
    return {eRet: 1, rateIds: [row.id], ...reward};
  }
  let selected;
  if (p.achieveId !== undefined) {
    if (!positiveID(p.achieveId) || p.type !== undefined) return fail('成就领取参数无效');
    selected = [Number(p.achieveId)];
  } else if (positiveID(p.type) && supportedGroups.has(Number(p.type))) {
    selected = claimable(data).filter(id => supported.get(id).row.group === Number(p.type));
  } else return fail('请选择当前支持的成就或分组');
  const available = new Set(claimable(data));
  if (!selected.length || selected.some(id => !available.has(id))) return fail('成就尚未达成、已领取或不在当前支持范围');
  let reward;
  try {
    store.update(r => {observe(r); reward = grant(r, selected.map(id => supported.get(id).row.reward)); r.achievements.claimed.push(...selected);});
  } catch (error) {return fail(error.message);}
  return {eRet: 1, achieveIdArr: selected, groupPoints: points(saved(store.get())), ...reward};
}
module.exports = {rpc, observe, recordNpcWin, recordPaintingWin, view, clientState, notification, rank: role => {try{return rank(saved(role));}catch{return 0;}}, supportedIDs: [...supported.keys()]};
