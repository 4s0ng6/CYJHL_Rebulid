const store = require('./store.cjs');
const T = require('./config/battle-config.json').tables;
const {integer} = require('./consumable-quantity.cjs');
const methods = new Set(['setChatPkAiSet','getChatPkAiSet','setChatPkOption','getFriendPartnerAiSet','setFriendPartnerAiSet']);
const record = value => value && typeof value === 'object' && !Array.isArray(value);

function validate(data) {
  if (!Array.isArray(data) || data.length > 50) throw Error('AI 最多 50 条');
  for (const row of data) {
    if (!Array.isArray(row?.c) || !Array.isArray(row.a) || row.c.length < 2 || row.c.length > 4 ||
        row.a.length < 1 || row.a.length > 2 || ![...row.c,...row.a].every(Number.isSafeInteger) ||
        ![0,1].includes(row.c[0]) || !T.aiset[row.c[1]] || ![1,2,3,4].includes(row.a[0]) ||
        row.a[0] === 1 && !T.skill[row.a[1]]) throw Error('AI 条件或动作无效');
  }
  return structuredClone(data);
}

function rpc(method,p={}) {
  if (!methods.has(method)) return null;
  const partner = method.includes('FriendPartnerAiSet'), id = integer(p.fpId);
  const role = store.get();
  if (partner && (!(id > 0) || !Object.hasOwn(role.friendPartners ?? {},id) || !record(role.friendPartners[id])))
    return {eRet:0,message:'伙伴不存在'};
  const saved = partner ? role.friendPartners[id].ai : role.playerAI;
  if (saved !== undefined && !record(saved)) return {eRet:0,message:'AI 设置记录无效'};
  const config = saved ?? {data:[],option:1,chatPkAiStatus:1,rankStatus:1,singleStatus:0,multipleStatus:0};
  if (method.startsWith('get')) return {eRet:1,...config,aiSetData:structuredClone(config.data)};
  let next;
  try {
    next = method === 'setChatPkOption' ? {...config,option:Number(p.option)?1:0} : {...config,data:validate(p.aiSetData)};
    for (const key of ['chatPkAiStatus','rankStatus','singleStatus','multipleStatus'])
      if (p[key] !== undefined) next[key] = Number(p[key]) ? 1 : 0;
  } catch(error) {return {eRet:0,message:error.message};}
  store.update(draft=>{
    if (partner) draft.friendPartners[id].ai = next;
    else draft.playerAI = next;
  });
  return {eRet:1,option:next.option};
}
module.exports = {rpc,validate};
