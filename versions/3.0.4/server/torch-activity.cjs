const {torch_task:tasks,torch_altar:altars} = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const {weighted} = require('./bookshop.cjs');
const {playWindow} = require('./activity-schedule.cjs');
const {integer}=require('./consumable-quantity.cjs');
const methods = new Set(['getTorchData','torchTaskComplete','torchAltar']);
const dayOf = now => Math.floor((now+8*3600000)/86400000);
const pools = new Map(Object.values(altars).map(row=>[row.id,{
  counts:row.type.split('|').map(value=>value.split(',').map(Number)),
  rewards:row.reward.split('|').map(value=>value.split(',').map(Number))
}]));
function completed(role,day) {
  const state = role.torchActivity;
  if (state === undefined) return [];
  if (state?.version !== 1 || !Number.isSafeInteger(state.day) || state.day<0 || !Array.isArray(state.ids) ||
      new Set(state.ids).size!==state.ids.length ||
      !state.ids.every(id=>Number.isSafeInteger(id) && Object.hasOwn(tasks,id)))
    throw Error('祭火任务记录无效，已保留原数据');
  if (day < state.day) throw Error('当前服务端日期早于上次领取记录');
  return state.day === day ? [...state.ids] : [];
}
function submission(row,map) {
  const pairs = Object.entries(map || {});
  if (row.type === 1 && !pairs.length) return [];
  if (row.type !== 2 || !pairs.length || Array.isArray(map)) throw Error('祭火任务材料无效');
  const [quantity,ids] = row.require.split('|'), allowed = new Set(ids.split(','));
  let total = 0;
  for (const [id,count] of pairs) {
    if (!allowed.has(id) || !Number.isSafeInteger(count) || count <= 0) throw Error('祭火任务材料不符');
    total += count;
  }
  if (total !== Number(quantity)) throw Error('祭火任务提交数量不符');
  return pairs;
}
function rpc(method,p={},now=Date.now()) {
  if (!methods.has(method)) return null;
  try {
    const window = playWindow(81,now);
    if (!window.open) throw Error('祭火活动未开放');
    const store = require('./store.cjs'), role = store.get(), day = dayOf(now);
    if (p.roleID !== undefined && integer(p.roleID) !== role.roleID) throw Error('角色不匹配');
    const output = {eRet:1,endTime:window.end,activeendtime:window.playEnd,torchData:{cts:completed(role,day)}};
    if (method === 'getTorchData') return output;
    // TorchAltarUI hides tasks at activeendtime. The final two days
    // permit spending previously earned torches until endTime.
    if (method==='torchTaskComplete' && now>=window.playEnd) throw Error('祭火任务已结束，可使用已有火把');
    const rewardArray = {};
    store.update(next=>{
      if (method === 'torchTaskComplete') {
        const row = tasks[integer(p.taskId)], ids = completed(next,day);
        if (!row || ids.includes(row.id)) throw Error('祭火任务无效或今日已经完成');
        if (!inventory.pay(next,submission(row,p.itemMap))) throw Error('祭火任务材料不足');
        rewardArray[row.reward[0]] = row.reward[1];
        ids.push(row.id);
        next.torchActivity = {version:1,day,ids};
        output.torchData.cts = ids;
      } else {
        const row = altars[integer(p.id)], n = p.num;
        if (!row || !Number.isSafeInteger(n) || n < 1 || n > 10000) throw Error('单次可点亮 1 至 10000 次祭坛');
        if (!inventory.pay(next,[row.cost],n)) throw Error('火把数量不足');
        const pool = pools.get(row.id);
        for (let i=0;i<n;i++) {
          const draws = weighted(pool.counts, pair=>pair[1])[0];
          for (let j=0;j<draws;j++) {
            const [id,num] = weighted(pool.rewards, item=>item[2]);
            rewardArray[id] = (rewardArray[id] || 0) + num;
          }
        }
      }
      for (const [id,num] of Object.entries(rewardArray)) {
        if (!inventory.canCredit(next,id,num)) throw Error('祭火奖励超出库存上限');
        inventory.change(next,id,num);
      }
    });
    return {...output,rewardArray};
  } catch (error) { return {eRet:0,localUnsupported:true,message:error.message}; }
}
module.exports = {rpc};
