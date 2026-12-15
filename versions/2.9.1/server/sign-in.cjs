// Native sevendays / DragonAdventModel, active[19], SignIn. This is the dated
// cumulative login event, not the new-account sevenday/target task system.
const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const DAY = 86400000, OFFSET = 8 * 3600000;
const methods = new Set(['GetSevenDaysData', 'SevenDaysAwards']);
const fail = message => ({eRet: 0, localUnsupported: true, message});

function definition(tables = B) {
  const event = tables.active?.[19], rows = Object.values(tables.SignIn || {}).sort((a,b) => a.id-b.id);
  if (!event || event.type !== 2 || event.begintime?.length !== 1 || event.endtime?.length !== 1 ||
      ![event.begintime[0],event.endtime[0]].every(Number.isSafeInteger) || event.begintime[0] >= event.endtime[0])
    throw Error('签到活动缺少有效的原版绝对时间窗口');
  if (rows.length !== 10) throw Error('当前仅支持已核对的十日签到配置');
  const rewards = rows.map((row,index) => {
    if (row.vice !== 0) throw Error('签到副奖励格式尚未核实，不能发放');
    const id = typeof row.icon === 'string' && /^[1-9]\d*$/.test(row.icon) ? Number(row.icon) : 0;
    if (row.id !== index+1 || !Number.isSafeInteger(id) || !tables.item?.[id] || tables.item[id].EquipType ||
        !Number.isSafeInteger(row.main) || row.main <= 0)
      throw Error('签到单奖励配置无效或尚未支持');
    // item points to a display-only "day N" box. No missing drop is inferred.
    return {id, quantity: row.main};
  });
  const start = event.begintime[0], end = event.endtime[0];
  return {start,end,key:`19:${start}:${end}`,rewards};
}
function ledger(role) {
  const result = {version:1,events:{}};
  if (role.signIn === undefined) return result;
  if (!role.signIn || typeof role.signIn !== 'object' || Array.isArray(role.signIn) || role.signIn.version !== 1 ||
      !role.signIn.events || typeof role.signIn.events !== 'object' || Array.isArray(role.signIn.events))
    throw Error('签到领取记录版本或格式尚未支持，不能重置后再次领取');
  for (const [key,value] of Object.entries(role.signIn.events)) {
    if (!/^19:\d+:\d+$/.test(key) || !Number.isSafeInteger(value?.claimed) || value.claimed < 0 ||
        value.claimed > 10 || !Number.isSafeInteger(value.lastDay) || value.lastDay < 0)
      throw Error('签到领取记录无效，不能重置后再次领取');
    result.events[key] = {claimed:value.claimed,lastDay:value.lastDay};
  }
  return result;
}
// Called at the store boundary: rebirth/client snapshots cannot erase claims.
// This copies only server state; this ledger is never accepted from local/save.
function preserve(role, before) {
  if (before?.signIn === undefined && role.signIn === undefined) return;
  let previous;
  try {previous = ledger(before || {});}
  catch {
    // A downgrade or damaged event record disables only this feature. Keep
    // the opaque server ledger even across rebirth, without freezing unrelated
    // role transactions or treating the unknown history as a fresh claim.
    role.signIn = structuredClone(before.signIn);
    return;
  }
  const next = ledger(role);
  for (const [key,old] of Object.entries(previous.events)) {
    const current = next.events[key];
    next.events[key] = {claimed:Math.max(old.claimed,current?.claimed || 0),
      lastDay:Math.max(old.lastDay,current?.lastDay || 0)};
  }
  if (!Object.keys(next.events).length) return;
  role.signIn = next;
}
function state(role, now, config) {
  if (!Number.isSafeInteger(now) || now < 0) throw Error('服务端签到时间无效');
  const saved = ledger(role), data = saved.events[config.key] || {claimed:0,lastDay:0};
  const day = Math.floor((now+OFFSET)/DAY), open = config.open;
  const ready = open && data.claimed < config.rewards.length && day > data.lastDay;
  // Original start/showAnim use the array length as the claimed prefix and
  // subtract one only when the last entry is 1 (today's available claim).
  const SevenDaysArr = Array(data.claimed).fill(2);
  if (ready) SevenDaysArr.push(1);
  return {saved,data,day,open,ready,SevenDaysArr};
}
function currentDefinition(tables, now) {
  // The reward ledger keeps the original campaign key when an administrator
  // extends or reopens the same set of rewards.
  return {...definition(tables), ...require('./activity-schedule.cjs').windowFor(19,now)};
}
function view(role, now = Date.now(), tables = B) {
  try {
    const config = currentDefinition(tables,now), current = state(role,now,config);
    return {eRet:1,SevenDaysArr:current.SevenDaysArr,beginTime:config.start,endTime:config.end};
  } catch(error) {return {...fail(error.message),SevenDaysArr:[]};}
}
function activity(role, now = Date.now(), tables = B) {
  try {
    const config = currentDefinition(tables,now), current = state(role,now,config);
    return {activityList:current.open ? [19] : [],activeRed:{19:current.ready ? 1 : 0}};
  } catch {return {activityList:[],activeRed:{19:0}};}
}
function createService({clock = () => Date.now(), store, tables = B} = {}) {
  return {
    view:(role,now=clock(),source=tables)=>view(role,now,source),
    activity:(role,now=clock(),source=tables)=>activity(role,now,source),
    rpc(method,p = {}) {
    if (!methods.has(method)) return null;
    const repository = store || require('./store.cjs');
    try {
      const now = clock(), config = currentDefinition(tables,now), role = repository.get();
      if (p.roleID !== undefined && (!['string','number'].includes(typeof p.roleID) ||
          !/^[1-9]\d*$/.test(String(p.roleID)) || Number(p.roleID) !== role.roleID))
        return fail('不能领取其他角色的签到奖励');
      const current = state(role,now,config);
      if (!current.open) return {...fail('签到活动尚未开始或已经结束'),SevenDaysArr:current.SevenDaysArr};
      if (method === 'GetSevenDaysData') return view(role,now,tables);
      if (!current.ready) return fail('今日签到已经领取或本期奖励已全部领取');
      let rewardArray;
      const after = repository.update(next => {
        const latest = state(next,now,config);
        if (!latest.ready) throw Error('今日签到已经领取或本期奖励已全部领取');
        const reward = config.rewards[latest.data.claimed], total = inventory.count(next,reward.id)+reward.quantity;
        if (!Number.isSafeInteger(total) || total < 0) throw Error('签到奖励超出有效库存范围');
        inventory.change(next,reward.id,reward.quantity);
        latest.saved.events[config.key] = {claimed:latest.data.claimed+1,lastDay:latest.day};
        next.signIn = latest.saved;
        rewardArray = {[reward.id]:reward.quantity};
      });
      return {...view(after,now,tables),rewardArray};
    } catch(error) {return fail(error.message);}
  }};
}
module.exports = {...createService(),createService,preserve,definition};
