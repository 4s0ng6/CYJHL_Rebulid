// Ordinary TaskModel / TaskSystemMgr contracts. Ring and rogue routes remain
// with their existing dispatchers. Client snapshots are still mixed-trust;
// these checks use persisted state, not the request's item/condition claims.
const T = require('./config/tables.json');
const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const conditions = require('./gameplay-conditions.cjs');
const intimacy = require('./task-intimacy.cjs');
const knownConditions = new Set([1,2,3,4,5,6,8,9,10,11,12,13,14,16,18,19,20,22,23,24,29,30,31,32,34,36,37,38,39]);
const positive = value => (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
const completed = (role,id) => (role.finishTaskObj || []).some(value => String(value).split(',')[0] === String(id));
// Earlier snapshots also stored decimal task IDs as strings.
const accepted = (role,id) => role.acceptTaskArray.some(value=>String(value)===String(id));
const without = (list,id) => list.filter(value=>String(value)!==String(id));
const fail = (message,eRet=2) => ({eRet,message});
const unsupported = message => ({eRet:0,localUnsupported:true,message});

function itemCount(role,id) {
  if (T.item[id]?.Type !== 1) return inventory.count(role,id);
  return Object.entries(role.PlayerEquip || {}).reduce((total,[uid,row]) => total +
    (row[0] === 1 && Number(uid) === id ? Number(row[1]) || 0 : row[0] === 2 && row[1] === id ? 1 : 0),0);
}

// Three-valued evaluation: an unknown native condition is not silently false.
// Preserve legacy acceptance where only an unaudited condition can decide; a
// proved-false AND / impossible quorum is still rejected. All current Require
// fields are "0"; future unknown completion rules must be audited before awards.
function expression(role,text,{now=Date.now()}={}) {
  // Native judgeTaskCondition accepts an empty conjunction (four legacy
  // rows). An integer quorum larger than the number of clauses cannot pass.
  if (text === '' || String(text) === '0') return {value:true,unknown:[]};
  if (typeof text !== 'string') return {value:null,unknown:['schema']};
  const parts=text.split('|'),required=Number(parts.pop()),check=conditions.checker(role,{now}),unknown=[];
  if (!parts.length || !Number.isSafeInteger(required) || required < 0)
    return {value:null,unknown:['schema']};
  if (required > parts.length) return {value:false,unknown:[]};
  let passed=0,undecided=0;
  for (const part of parts) {
    const row=part.split(',').map(Number),[kind,id,n]=row;
    let value;
    if (!row.every(Number.isFinite) || !knownConditions.has(kind) ||
      ([2,3].includes(kind) && ![1,2,3,4,5,6,11,12,14,15,16,17,18,19,20,21].includes(id))) {
      unknown.push(kind);undecided++;continue;
    }
    if (kind===5 || kind===6) value=kind===5?itemCount(role,id)>=n:itemCount(role,id)<n;
    else if (kind===22) value=false; // Original checkAttribute1 deliberately has no branch body.
    else if (kind===32) value=Number(role.goodAndEvilData?.type)>0 && Number(role.goodAndEvilData.type)===id;
    else value=check(row);
    if (value) passed++;
  }
  const needed=required || parts.length;
  return {value:passed>=needed?true:passed+undecided<needed?false:null,unknown:[...new Set(unknown)]};
}

function itemRequirements(task) {
  const parts=String(task.SpRequire).split('|');
  // Five original multi-item rows end with |0. Native judgeItemRequire skips
  // that sentinel (0 < undefined is false); it is not an additional item.
  if (parts.length>1 && parts.at(-1)==='0') parts.pop();
  const totals={};
  for (const text of parts) {
    const pair=text.split(',');
    if (pair.length!==2 || !positive(pair[0]) || !positive(pair[1]) || !T.item[pair[0]]) return null;
    const [id,n]=pair.map(Number);totals[id]=(totals[id]||0)+n;
    if (!Number.isSafeInteger(totals[id])) return null;
  }
  return Object.entries(totals).map(([id,n])=>[Number(id),n]);
}

function equipmentID(role,itemID,requested) {
  const worn=new Set(Object.values(role.equipments||{}).map(Number));
  function eligible(uid) {
    const row=role.PlayerEquip?.[uid];
    if (!row) return false;
    if (row[0]===1) return uid===itemID && row[1]>(worn.has(uid)?1:0);
    return row[0]===2 && row[1]===itemID && !worn.has(uid) && Object.keys(row[2]||{}).length===1;
  }
  if (requested!==undefined) return positive(requested) && eligible(Number(requested)) ? Number(requested) : 0;
  // Original EqUtils.getEquipOrUid prefers a spare plain copy, then a one-
  // attribute instance. It does not silently choose another after lock failure.
  if (eligible(itemID)) return itemID;
  return Object.keys(role.PlayerEquip||{}).map(Number).find(eligible)||0;
}

function costPlan(role,task,p) {
  if (task.Type!==2) return {items:[],equipment:[]};
  const pairs=itemRequirements(task);
  if (!pairs) return unsupported('任务提交物品配置尚未核实');
  const gear=pairs.filter(([id])=>T.item[id].Type===1);
  if (gear.length && (pairs.length!==1 || pairs[0][1]!==1)) return unsupported('任务装备提交数量或组合尚未核实');
  if (gear.length) {
    const uid=equipmentID(role,gear[0][0],p.ItemID);
    if (!uid) return fail('缺少可提交的任务装备');
    if ((role.equipLocks||[]).map(Number).includes(uid)) return fail('装备已锁定，请先解锁',11);
    if (Number(role.forging?.sourceID)===uid) return fail('该装备正在重铸');
    const row=role.PlayerEquip[uid];
    if (Array.isArray(row[3])&&row[3].some(Number) || Object.values(role.gemData||{}).some(gem=>Array.isArray(gem?.[3])&&gem[3].some(value=>Number(value)===uid)))
      return unsupported('请先卸下任务装备的魂晶；带魂晶装备的任务提交规则尚未核实');
    return {items:[],equipment:[uid]};
  }
  if (pairs.some(([id,n])=>!Number.isSafeInteger(itemCount(role,id)) || itemCount(role,id)<n)) return fail('任务提交物品不足');
  return {items:pairs,equipment:[]};
}

function consume(role,plan) {
  for (const [id,n] of plan.items) inventory.change(role,id,-n);
  for (const uid of plan.equipment) {
    const row=role.PlayerEquip[uid];
    if (row[0]===1 && row[1]>1) row[1]--;
    else {
      delete role.PlayerEquip[uid];
      for (const name of ['inheritObj','inheritOrigins','washEquip','washStats']) delete role[name]?.[uid];
    }
  }
}

function recordWin(role,npcID) {
  const id=Number(npcID);
  if (!(role.acceptTaskArray||[]).some(taskID=>T.tasknew[taskID]?.Type===3 && Number(T.tasknew[taskID].SpRequire)===id)) return;
  // A private persisted battle event, never accepted from /local/save. The
  // ordinary battle-result endpoint calls this only after native replay wins.
  (role.ordinaryTaskWins||={})[id]=true;
}

function createService({store=require('./store.cjs'),clock=Date.now,grant=(...args)=>require('./game.cjs').reward(...args)}={}) {
  function rpc(method,p={}) {
    if (!['acceptTask','getFinishTaskAward'].includes(method)) return null;
    if (!positive(p.taskID)) return fail('任务编号无效');
    const id=Number(p.taskID),task=T.tasknew[id];
    if (!task || ![1,2,3].includes(task.Type) || !require('./tower/event-policy.cjs').taskEnabled(id)) return fail('任务不可用');
    if (p.roleID!==undefined && (!positive(p.roleID)||Number(p.roleID)!==store.get().roleID)) return fail('角色不匹配');
    const now=clock(),role=store.get();
    if (!task.Repeat && completed(role,id)) return fail('任务已完成');
    if (method==='acceptTask') {
      if (accepted(role,id)) return {eRet:1,taskID:id};
      if (task.Type===3 && !B.npc[task.SpRequire]) return unsupported('任务缺少可挑战的对手，暂不可接取');
      const gate=expression(role,task['Pre-Require'],{now});
      if (gate.value===false) return fail('任务前置条件未满足');
      const window=B.tasktime?.[id];
      // Native judgeNoNpcTask omits checkTaskTime; NPC task discovery applies it.
      if (task.ReceiveNpc && window && !(now>=Number(window.begintime)&&now<Number(window.endtime))) return fail('任务不在开放时间');
      store.update(draft=>{
        draft.acceptTaskArray.push(id);
        draft.acceptTaskOrder=[id,...without(draft.acceptTaskOrder,id)];
      });
      return {eRet:1,taskID:id};
    }
    const choose=p.choose===undefined?0:Number(p.choose);
    if (!Number.isSafeInteger(choose)||choose<0||choose>3 || p.choose!==undefined && !['number','string'].includes(typeof p.choose)) return fail('任务选项无效');
    if (!accepted(role,id)) return fail('任务未接取');
    // Native finish dialogs use one-based choices. Recording zero at 100060
    // would permanently exclude both 100070 and 100080 on a fresh storyline.
    if (role.creationVersion===1 && task.TaskType===1 && task.FinishDialog.length===1) {
      const options=B.dialog[task.FinishDialog[0]]?.Choose;
      if (options?.length>1 && (choose<1 || choose>options.length)) return fail('请先选择剧情分支');
    }
    const requirement=expression(role,task.Require,{now});
    if (requirement.value===null) return unsupported('任务完成条件尚未核实');
    if (!requirement.value) return fail('任务完成条件未满足');
    if (task.Type===3 && role.ordinaryTaskWins?.[Number(task.SpRequire)]!==true) return fail('尚未完成任务战斗');
    const plan=costPlan(role,task,p);
    if (plan.eRet!==undefined) return plan;
    const changes=intimacy.plan(role,task.likability);
    if (!changes) return unsupported('任务好感度配置或记录异常，已保留原数据');
    let rewards;
    store.update(draft=>{
      // Recheck within the same commit that consumes and grants. School resets
      // remain legal because they intentionally clear the current finish list.
      if (!accepted(draft,id) || !task.Repeat&&completed(draft,id)) throw Error('任务状态已变化');
      const current=costPlan(draft,task,p);if(current.eRet!==undefined)throw Error(current.message);
      consume(draft,current);
      intimacy.apply(draft,changes);
      rewards=grant(draft,task.Reward,undefined,id===216490?{Item1:{id:10294,quantity:1},probability1:100}:undefined);
      draft.acceptTaskArray=without(draft.acceptTaskArray,id);
      if (!task.Repeat) {
        draft.finishTaskObj=draft.finishTaskObj.filter(value=>!String(value).startsWith(id+','));draft.finishTaskObj.push(id+','+choose);
        // clearTaskListFunc clears finished first, otherwise accepted + order.
        for(const value of task.clear_task||[]) {
          const clearID=Number(value);
          if(completed(draft,clearID)) draft.finishTaskObj=draft.finishTaskObj.filter(value=>!String(value).startsWith(clearID+','));
          else if(accepted(draft,clearID)) {
            draft.acceptTaskArray=without(draft.acceptTaskArray,clearID);
            draft.acceptTaskOrder=without(draft.acceptTaskOrder,clearID);
          }
        }
      }
      // taskOrder is recent task history as well as accepted task ordering.
      draft.acceptTaskOrder=[id,...without(draft.acceptTaskOrder,id)];
      if(task.Type===3)delete draft.ordinaryTaskWins?.[Number(task.SpRequire)];
      for(const npc of Object.keys(draft.ordinaryTaskWins||{})) if(!draft.acceptTaskArray.some(taskID=>T.tasknew[taskID]?.Type===3 && Number(T.tasknew[taskID].SpRequire)===Number(npc)))delete draft.ordinaryTaskWins[npc];
      draft.PlayerTaskTimeObj||={};draft.PlayerTaskTimeObj[id]=[draft.PlayerTaskTimeObj[id]?.[0]||now,now];
      if(task.Record)draft.taskLog.push('1,'+id);
      require('./tower/state.cjs').finishTask(draft,id);
    });
    return {eRet:1,taskID:id,...rewards};
  }
  return {rpc};
}
module.exports={...createService(),createService,expression,itemRequirements,equipmentID,costPlan,recordWin,knownConditions};
