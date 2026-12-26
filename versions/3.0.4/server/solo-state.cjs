// Pure draft operations for ordinary solo combat. Callers commit inventory,
// authoritative vitals/rewards and these records in the SAME store.update.
// No runtime entity, full role or authentication token is persisted here.
const crypto = require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const TTL = 30 * 60 * 1000, MAX_ACTIONS = 10000, MAX_JSON_BYTES = 2e6;
const positive = value => Number.isSafeInteger(value) && value > 0;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const failure = (code,message) => {const error=Error(message);error.code=code;return error;};
const bad = message => failure('SOLO_INVALID',message);

// Sort object keys so an equivalent JSON action is not invalid merely because
// its transport changed property order. Non-JSON numbers never enter a ledger.
function canonical(value) {
  const seen = new Set();
  function encode(data) {
    if (data === null || typeof data === 'string' || typeof data === 'boolean') return JSON.stringify(data);
    if (typeof data === 'number') {if (!Number.isFinite(data)) throw bad('战斗数据含无效数值');return JSON.stringify(data);}
    if (!data || typeof data !== 'object' || seen.has(data)) throw bad('战斗数据不是有效 JSON');
    seen.add(data);
    const result = Array.isArray(data)
      ? '['+Array.from(data,value=>encode(value)).join(',')+']'
      : '{'+Object.keys(data).sort().map(key=>JSON.stringify(key)+':'+encode(data[key])).join(',')+'}';
    seen.delete(data);return result;
  }
  const text=encode(value);
  if (Buffer.byteLength(text)>MAX_JSON_BYTES) throw bad('战斗数据超出有效长度');
  return text;
}
const copy = value => JSON.parse(canonical(value));
function transportInput(input) {
  // Original cycle/base arrays have holes before their first JSON transport.
  // Freeze exactly what HTTP and the role journal retain: holes become null,
  // undefined object properties disappear. Action logs stay strict JSON.
  let text;
  try {text=JSON.stringify(input,(_key,value)=>{
    if (typeof value==='number' && !Number.isFinite(value) || ['function','symbol','bigint'].includes(typeof value))
      throw bad('战斗冻结输入不是有效 JSON');
    return value;
  });} catch(error) {throw bad(error.message);}
  return copy(JSON.parse(text));
}
function clock(now) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(now+TTL)) throw bad('战斗时间无效');
  return now;
}
function owner(sessionID) {
  if (typeof sessionID !== 'string' || !sessionID.length || sessionID.length>4096) throw bad('战斗缺少登录身份');
  return hash(sessionID);
}
function epoch(role) {
  const value=role.lifeEpoch??0;
  if (!Number.isSafeInteger(value) || value<0) throw bad('角色世代无效');
  return value;
}
function actionsHash(actions) {
  if (!Array.isArray(actions) || actions.length>MAX_ACTIONS) throw bad('战斗动作记录无效或过长');
  return hash(canonical(actions));
}
function paid(items) {
  if (!Array.isArray(items) || items.length>MAX_ACTIONS || !items.every(positive)) throw bad('战斗药品凭证无效');
  return items;
}
function stored(role) {
  const value=role.soloBattle;
  if (value===undefined) return null;
  if (!object(value) || value.version!==1 || !['active','settled'].includes(value.status) ||
      typeof value.id!=='string' || !value.id.length || value.roleID!==String(role.roleID) ||
      !/^[a-f0-9]{64}$/.test(value.ownerHash) || !Number.isSafeInteger(value.lifeEpoch) || value.lifeEpoch<0 ||
      !positive(value.seed) || !positive(value.npcID) || !Number.isSafeInteger(value.startedAt) || value.startedAt<0 ||
      value.expiresAt!==value.startedAt+TTL || !/^[a-f0-9]{64}$/.test(value.inputHash) ||
      !Number.isSafeInteger(value.committedActionCount) || value.committedActionCount<0 || value.committedActionCount>MAX_ACTIONS ||
      !/^[a-f0-9]{64}$/.test(value.prefixHash)) throw bad('现有战斗会话版本或格式尚未支持');
  paid(value.paidItems);
  if (!Number.isSafeInteger(value.appliedCoins)) throw bad('现有战斗银两凭证无效');
  if (value.paidItems.length && (!object(value.lastPayment) || value.lastPayment.itemID!==value.paidItems.at(-1) ||
      value.lastPayment.actionCount!==value.committedActionCount)) throw bad('现有战斗药品凭证不完整');
  if (value.status==='active') {
    if (!object(value.input) || value.input.version!==1 || value.input.seed!==value.seed || value.input.npcID!==value.npcID ||
        hash(canonical(value.input))!==value.inputHash) throw bad('现有战斗冻结数据已损坏');
  } else if (!object(value.receipt) || !Number.isSafeInteger(value.settledAt) || value.settledAt<value.startedAt ||
      !Number.isSafeInteger(value.settledActionCount) || value.settledActionCount<value.committedActionCount || value.settledActionCount>MAX_ACTIONS ||
      !/^[a-f0-9]{64}$/.test(value.settledActionHash)) throw bad('现有战斗结算记录不完整');
  return value;
}

function begin(role,{input,sessionID,battleID,now=Date.now()}={}) {
  clock(now);const ownerHash=owner(sessionID),lifeEpoch=epoch(role),old=stored(role);
  if (!object(input) || input.version!==1 || !positive(input.seed) || !positive(input.npcID) ||
      !object(input.playerData) || !object(input.npcData)) throw bad('战斗冻结输入无效');
  let reason='new';
  if (old) {
    reason=old.lifeEpoch!==lifeEpoch?'lifeEpoch':old.ownerHash!==ownerHash?'session':old.status==='settled'?'settled':now>old.expiresAt?'expired':'active';
  }
  if (battleID!==undefined) {
    // Only an explicit retry of the current ID reuses its frozen input. New
    // battle starts abandon the previous attempt, preserving already paid
    // items/vitals and never refunding or rewarding the abandoned attempt.
    if (!old || battleID!==old.id || reason!=='active' || old.npcID!==input.npcID)
      throw failure('SOLO_STALE','要重试的战斗会话已失效');
    return {created:false,reason,battle:copy(old)};
  }
  if(reason==='active')reason='replaced';
  const frozen=transportInput(input);
  role.soloBattle={version:1,status:'active',id:crypto.randomUUID(),roleID:String(role.roleID),
    ownerHash,lifeEpoch,seed:frozen.seed,npcID:frozen.npcID,startedAt:now,expiresAt:now+TTL,
    input:frozen,inputHash:hash(canonical(frozen)),paidItems:[],appliedCoins:0,committedActionCount:0,prefixHash:actionsHash([])};
  return {created:true,reason,battle:copy(role.soloBattle)};
}
function current(role,identity,now,active=false) {
  clock(now);const battle=stored(role);
  if (!battle) throw failure('SOLO_MISSING','没有当前战斗会话');
  if (!identity || identity.battleID!==battle.id ||
      identity.seed!==undefined && identity.seed!==battle.seed || identity.npcID!==undefined && identity.npcID!==battle.npcID)
    throw failure('SOLO_STALE','战斗身份已变化，请重新进入战斗');
  if (battle.lifeEpoch!==epoch(role)) throw failure('SOLO_LIFE_CHANGED','角色已进入新一世，旧战斗不能结算');
  if (battle.ownerHash!==owner(identity.sessionID)) throw failure('SOLO_SESSION_CHANGED','登录身份已变化，旧战斗不能结算');
  if (now<battle.startedAt) throw bad('当前时间早于战斗开始时间');
  if (battle.status==='active' && now>battle.expiresAt) throw failure('SOLO_EXPIRED','战斗会话已过期');
  if (active && battle.status!=='active') throw failure('SOLO_SETTLED','当前战斗已经结算');
  return battle;
}
function get(role,identity,now=Date.now()) {return copy(current(role,identity,now));}
function prefix(battle,actions) {
  actionsHash(actions);
  if (actions.length<battle.committedActionCount || actionsHash(actions.slice(0,battle.committedActionCount))!==battle.prefixHash)
    throw failure('SOLO_PREFIX_CHANGED','已使用药品的战斗动作不能删除或改写');
}
function checkPrefix(role,identity,actions,now=Date.now()) {
  const battle=current(role,identity,now);prefix(battle,actions);return copy(battle);
}
function medicine(role,identity,{itemID,actions},now=Date.now()) {
  const battle=current(role,identity,now,true);prefix(battle,actions);
  if (!positive(itemID) || !actions.length) throw bad('战斗用药参数无效');
  const duplicate=actions.length===battle.committedActionCount;
  if (duplicate && battle.lastPayment?.itemID!==itemID) throw failure('SOLO_PREFIX_CHANGED','该动作已记录其他药品');
  const paidItems=duplicate?[...battle.paidItems]:[...battle.paidItems,itemID];paid(paidItems);
  return {duplicate,paidItems,battle:copy(battle)};
}
function appendMedicine(role,identity,request,now=Date.now()) {
  const result=medicine(role,identity,request,now);
  const deltaCoins=coinProgress(result.battle,request.coinsSpent,result.duplicate);
  if (!result.duplicate) {
    const battle=role.soloBattle;
    battle.paidItems=result.paidItems;
    battle.committedActionCount=request.actions.length;battle.prefixHash=actionsHash(request.actions);
    battle.lastPayment={itemID:request.itemID,actionCount:request.actions.length};
    battle.appliedCoins=request.coinsSpent;
  }
  return {...result,deltaCoins,battle:copy(role.soloBattle)};
}
function coinProgress(battle,coinsSpent,duplicate=false) {
  // Native Ef142 can recover coins. This is signed NET spend, not a monotonic
  // cost counter; the immutable action prefix and engine replay authorize it.
  const delta=coinsSpent-battle.appliedCoins;
  if (!Number.isSafeInteger(coinsSpent) || !Number.isSafeInteger(delta) || duplicate && coinsSpent!==battle.appliedCoins)
    throw failure('SOLO_COINS_MISMATCH','战斗银两消耗与已结算动作不一致');
  return delta;
}
function settle(role,identity,{actions,usedItems,coinsSpent,receipt},now=Date.now()) {
  const battle=current(role,identity,now);prefix(battle,actions);
  // EndBattle always has seed/npcID. Medicine calls need only the server-issued
  // opaque battle ID, but a settlement may not omit these original fields.
  if (identity.seed!==battle.seed || identity.npcID!==battle.npcID) throw failure('SOLO_STALE','结算缺少匹配的战斗种子或对手');
  paid(usedItems);
  if (usedItems.length!==battle.paidItems.length || usedItems.some((id,index)=>id!==battle.paidItems[index]))
    throw failure('SOLO_MEDICINE_MISMATCH','战斗用药与已扣除药品不一致');
  const actionHash=actionsHash(actions);
  const deltaCoins=coinProgress(battle,coinsSpent,battle.status==='settled');
  if (battle.status==='settled') {
    if (actions.length!==battle.settledActionCount || actionHash!==battle.settledActionHash) throw failure('SOLO_PREFIX_CHANGED','战斗已经按另一份动作记录结算');
    return {duplicate:true,deltaCoins:0,battle:copy(battle),receipt:copy(battle.receipt)};
  }
  if (!object(receipt)) throw bad('战斗结算回执无效');
  const result=copy(receipt);
  Object.assign(battle,{status:'settled',settledAt:now,settledActionCount:actions.length,settledActionHash:actionHash,receipt:result,appliedCoins:coinsSpent});
  delete battle.input;
  return {duplicate:false,deltaCoins,battle:copy(battle),receipt:copy(result)};
}
// These values feed the frozen player/NPC inputs, reward context or exclusive
// player activity. Social/chat/mail metadata and feature ledgers are separate.
const combatFields=Object.freeze([
  'roleID','serverID','lifeEpoch','adminRevision','baseValueAy','skillMap','equipments','PlayerEquip','gemData','veinObj','inheritObj',
  'skillGrasp','innerFusion','playerAI','aiSetData','marryObj','friendPartners','skillSkinData','titivateObj','titivateExpiresAt',
  'WeapToSkill','breakthroughStats','realm','adminSkillIDs','equipTitle','wId','itemObj','bloodEndTime',
  'isRogueRole','treasure','talentMap','map','acceptTaskArray','finishTaskObj','youngTimes',
  'training','skillBreak','woodTraining','gathering','rogueRun','towerRun','instanceRun',
]);
function reconcile(before,next) {
  const old=before?.soloBattle,current=next?.soloBattle;
  // Unknown formats stay opaque. A new battle, a paid/replayed medicine
  // prefix, or a completed settlement is an explicit combat transaction.
  if(old?.version!==1 || current?.version!==1 || old.status!=='active' || current.status!=='active' ||
      current.id!==old.id || current.committedActionCount!==old.committedActionCount || current.appliedCoins!==old.appliedCoins)return false;
  if(!combatFields.some(key=>!isDeepStrictEqual(before[key],next[key])))return false;
  delete next.soloBattle;
  return true;
}
module.exports={TTL,MAX_ACTIONS,begin,get,checkPrefix,medicine,appendMedicine,settle,reconcile,validateStored:stored};
