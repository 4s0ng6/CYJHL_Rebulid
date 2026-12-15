const {randomInt} = require('node:crypto');
const tables = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const schedule = require('./activity-schedule.cjs');
const fish = tables.koicarp_active, boxes = tables.koicarp_active_box, tasks = tables.koicarp_active_task;
const bait = 10923, dayOf = now => Math.floor((now + 8*3600000)/86400000);
const methods = new Set(['getKoicarpData','getKoicarpTaskData','getKoicarpUnlockBox',
  'optionKoicarpAwards','lotteryKoicarp','koicarpTaskAwards']);
const natural = n => Number.isSafeInteger(n) && n >= 0;
const map = value => !!value && typeof value === 'object' && !Array.isArray(value);
const distinct = (value,check) => Array.isArray(value) && value.every(check) && new Set(value).size===value.length;
function validChoice(id,index) {
  if (!natural(index) || !Object.hasOwn(fish,id)) return false;
  const row = fish[id];
  return row.type === 3 ? Object.hasOwn(boxes,index) : row.type === 1 && index < inventory.parse(row.reward).length;
}
function progress(role,window) {
  let state = role.koiActivity;
  if (state !== undefined) {
    if (state?.version !== 1 || ![state.start,state.end,state.draws,state.carp,state.revision].every(natural) ||
        !map(state.picks) || !Object.entries(state.picks).every(([id,index])=>validChoice(id,index)) ||
        state.start>state.end || state.carp>state.draws ||
        !map(state.boxes) || !Object.entries(state.boxes).every(([id,n])=>Object.hasOwn(boxes,id) && natural(n) && (!boxes[id].limit || n<=boxes[id].limit)) ||
        !distinct(state.used,id=>natural(id) && fish[id] && fish[id].type!==3) ||
        !distinct(state.days,natural) || state.days.length>Object.keys(tasks).length ||
        !distinct(state.claimed,id=>natural(id) && Object.hasOwn(tasks,id) && tasks[id].condition<=state.days.length))
      throw Error('秋波渔影记录无效');
    if (window.start <= state.end && state.start <= window.end) return state;
    // The original activity retires its bait when the next campaign begins.
    const previous = inventory.count(role,bait);
    if (!natural(previous)) throw Error('鱼饵库存无效');
    if (previous) inventory.change(role,bait,-previous);
  }
  return role.koiActivity = {version:1,start:window.start,end:window.end,revision:0,draws:0,carp:0,
    picks:{},used:[],boxes:{},days:[],claimed:[]};
}
function visit(role,window,day) {
  const state = progress(role,window);
  state.end = window.end;
  if (state.days.length < Object.keys(tasks).length && !state.days.includes(day)) state.days.push(day);
  return state;
}
function recordVisit(window,now) {
  const store = require('./store.cjs'), role = store.get(), previous = role.koiActivity;
  const state = progress(role,window), today = dayOf(now);
  if (state !== previous || state.end !== window.end ||
      (state.days.length < Object.keys(tasks).length && !state.days.includes(today)))
    store.update(r=>visit(r,window,today));
}
function login() {
  const now = Date.now();
  // Opening a damaged activity reports its error via RPC. Other logins still work.
  try { const window = schedule.windowFor(96,now); if (window?.open) recordVisit(window,now); }
  catch (error) { console.error('秋波渔影登录进度',error.message); }
}
const view = s => ({dr:{...s.picks},ds:s.used.slice(),ic:s.carp});
const taskData = s => Object.fromEntries(Object.values(tasks).map(t=>[t.id,[
  Math.min(s.days.length,t.condition), s.claimed.includes(t.id) ? 2 : Number(s.days.length >= t.condition),
]]));
const boxOpen = (s,b) => s.draws >= b.condition && (!b.limit || (s.boxes[b.id] || 0) < b.limit);
function grant(role,rewards,[id,n]) {
  const previous = inventory.count(role,id);
  if (!tables.item[id] || !natural(n) || !n || !natural(previous) || !natural(previous+n)) throw Error('渔影奖励配置或库存无效');
  inventory.change(role,id,n);
  rewards[id] = (rewards[id] || 0) + n;
}
function draw(role,s,request) {
  const count = {1:1,2:5}[request.type];
  if (!count || !Number.isInteger(request.type)) throw Error('垂钓次数无效');
  const required = Object.values(fish).filter(row=>row.type!==2);
  if (!required.every(row=>Object.hasOwn(s.picks,row.id)) || !boxOpen(s,boxes[s.picks[13]])) throw Error('请先选定本轮各层和宝匣奖励');
  const available = inventory.count(role,bait);
  if (!natural(available) || available < count) throw Error('秋波鱼饵不足');
  if (!natural(s.draws+count)) throw Error('垂钓累计次数无效');
  const lotteryIds = [], rewardArray = {};
  for (let i=0; i<count; i++) {
    const carp = required.find(row=>row.type===1 && !s.used.includes(row.id));
    if (!carp) throw Error('渔影层数记录无效');
    const ordinary = Object.values(fish).filter(row=>row.type===2 && row.level===carp.level && !s.used.includes(row.id));
    const catchRow = !ordinary.length || randomInt(100)<carp.weight ? carp : ordinary[randomInt(ordinary.length)];
    s.used.push(catchRow.id);
    lotteryIds.push(catchRow.id);
    const pairs = inventory.parse(catchRow.reward);
    grant(role,rewardArray,pairs[catchRow.type===1 ? s.picks[catchRow.id] : 0]);
    s.draws++;
    if (catchRow.type===1) s.carp++;
    if (catchRow.type===1 && catchRow.level===3) {
      const box = boxes[s.picks[13]];
      grant(role,rewardArray,box.reward);
      s.boxes[box.id] = (s.boxes[box.id] || 0)+1;
      s.used = []; s.picks = {};
      break;
    }
  }
  inventory.change(role,bait,-lotteryIds.length);
  return {lotteryIds,rewardArray};
}
function rpc(method,p={}) {
  if (!methods.has(method)) return null;
  try {
    const now = Date.now(), window = schedule.windowFor(96,now);
    if (!window?.open) throw Error('秋波渔影尚未开放或已经结束');
    const store = require('./store.cjs');
    if (p.roleID !== undefined && Number(p.roleID)!==Number(store.roleID())) throw Error('角色不匹配');
    recordVisit(window,now);
    const s = progress(store.get(),window);
    const token = state => ({localKoiRevision:state.revision,localKoiStart:state.start,localKoiRole:store.roleID()});
    if (method==='getKoicarpData') return {eRet:1,endTime:window.end,endTimeTwo:window.end,koicarpData:view(s),...token(s)};
    if (method==='getKoicarpTaskData') return {eRet:1,koicarpTaskData:taskData(s)};
    if (method==='getKoicarpUnlockBox') return {eRet:1,
      unlockBoxs:Object.values(boxes).filter(b=>s.draws>=b.condition).map(b=>b.id),
      bIc:Object.fromEntries(Object.keys(boxes).map(id=>[id,s.boxes[id] || 0]))};
    let response;
    store.update(role=>{
      const state = progress(role,window);
      if (p.localKoiRevision !== state.revision || p.localKoiStart !== state.start || p.localKoiRole !== store.roleID())
        throw Error('秋波渔影进度已变化，请重新打开活动');
      if (!natural(state.revision+1)) throw Error('秋波渔影进度记录无效');
      if (method==='koicarpTaskAwards') {
        const task = tasks[p.id];
        if (!Number.isSafeInteger(p.id) || !task || state.days.length<task.condition || state.claimed.includes(task.id))
          throw Error('当前无法领取此登录奖励');
        const rewardArray = {};
        for (const pair of inventory.parse(task.reward)) grant(role,rewardArray,pair);
        state.claimed.push(task.id);
        response = {rewardArray,koicarpTaskData:taskData(state)};
      } else if (method==='optionKoicarpAwards') {
        if (!Number.isSafeInteger(p.id) || !validChoice(p.id,p.index) || state.used.length ||
            (fish[p.id].type===3 && !boxOpen(state,boxes[p.index]))) throw Error('当前无法选择该奖励');
        state.picks[p.id] = p.index;
        response = {id:p.id,index:p.index};
      } else response = draw(role,state,p);
      state.revision++;
      Object.assign(response,{eRet:1,...token(state),koicarpData:view(state)});
    });
    return response;
  } catch (error) { return {eRet:0,localUnsupported:true,message:error.message}; }
}
module.exports = {rpc,login};
