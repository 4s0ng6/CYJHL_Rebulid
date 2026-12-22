// Ordinary NPC battles retain the original engine on both sides. Only frozen
// server inputs and validated actions may determine costs, vitals and rewards.
const crypto=require('node:crypto'),store=require('./store.cjs');
const state=require('./solo-state.cjs'),replay=require('./solo-replay.cjs');
const T=require('./config/tables.json'),B=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs');
const identity=p=>({battleID:p.localBattleID,sessionID:p.localSession,seed:p.seed,npcID:p.npcID===undefined?undefined:Number(p.npcID)});
function publicRole(role){const {soloBattle,innerFusion,...data}=role;return {...data,skillGrasp:require('./grasp-policy.cjs').publicGrasp(role.skillGrasp)};}
function duplicateResponse(receipt,battle){
  const role=store.get(),items=new Set([...battle.paidItems,...Object.keys(receipt.rewardArray||{}).map(Number)]);
  const ivch=Object.fromEntries([...items].filter(id=>![4001,4002,4003].includes(id)).map(id=>[id,role.itemObj[id]||0]));
  const eqch=Object.fromEntries(Object.keys(receipt.equipObj||{}).map(id=>[id,role.PlayerEquip[id]?[1,role.PlayerEquip[id]]:[0]]));
  const current={hp:role.baseValueAy[27],hplimit:role.baseValueAy[28],mp:role.baseValueAy[29]};
  return {...receipt,localDuplicate:true,...(receipt.localBattleResult?{localBattleResult:{...receipt.localBattleResult,...current}}:{}),
    note:{ivch,eqch,eco:{coins:role.baseValueAy[35],ptt:role.baseValueAy[34],exp:role.baseValueAy[18]},
      attrch:{curhp:current.hp,hplmt:current.hplimit,curmp:current.mp}}};
}
function vitals(role,result){
  role.baseValueAy[28]=Math.max(1,Math.min(result.hplimit,result.hpmax));
  role.baseValueAy[27]=Math.max(1,Math.min(result.hp,role.baseValueAy[28]));
  role.baseValueAy[29]=Math.max(0,result.mp);
}
function coins(role,result,battle){
  // Original Ef142/探云手 can recover coins, so this is a signed net cost.
  const cost=result.coinsSpent-(battle.appliedCoins||0),balance=role.baseValueAy[35]-cost;
  if(!Number.isSafeInteger(cost)||!Number.isSafeInteger(balance)||balance<0||balance>1e12)throw Error('战斗银两变化与当前余额不一致');
  role.baseValueAy[35]=balance;
}
function start(p){
  const npcID=Number(p.npcID);if(!T.npc[npcID])return {eRet:2};
  if(B.npc[npcID]?.fightarray?.length)return {eRet:0,message:'该对手须通过原多人战斗入口挑战'};
  if(require('./onhook.cjs').owner(store.get()))return {eRet:0,message:'请先结束挂机再进入战斗'};
  let battle;
  store.update(role=>{
    const rebirth=require('./rebirth.cjs');
    if(rebirth.eligible(role)&&Object.values(B.circle_story).some(row=>[1,2,3,4,5].some(i=>row['npc'+i]?.[0]===npcID)))rebirth.prepare(role,npcID);
    const input=replay.freezeRole(role,npcID,crypto.randomInt(1,0x7fffffff));
    // Fail before opening the native panel if a noncombat/dynamic table row
    // cannot produce the original engine's complete battle entities.
    replay.replay(input,[],{requireComplete:false});
    battle=state.begin(role,{input,sessionID:p.localSession,...(p.localBattleID?{battleID:p.localBattleID}:{})}).battle;
  });
  const input=battle.input;
  return {...publicRole(store.get()),...structuredClone(input.playerData),eRet:1,npcID:input.npcID,seed:input.seed,
    npcArr:require('./rogue/battle.cjs').packed(input.npcID,input.npcData),
    localBattleID:battle.id,localBattleNpcData:structuredClone(input.npcData)};
}
function medicine(p){
  if(Number(p.itemNum)!==1)throw Error('每个战斗用药动作只能使用一件道具');
  const itemID=Number(p.itemID),actions=p.localBattleActions,id=identity(p);
  const candidate=state.medicine(store.get(),id,{itemID,actions});
  const response={eRet:1,itemID,itemNum:1,localBattleID:id.battleID};
  if(candidate.duplicate)return duplicateResponse(response,candidate.battle);
  const last=actions.at(-1);
  if(last?.t!==2||last.itemID!==itemID)throw Error('战斗用药缺少对应的最后动作');
  const result=replay.replay(candidate.battle.input,actions,{paidItems:candidate.paidItems,requireComplete:false});
  store.update(role=>{
    const current=state.medicine(role,id,{itemID,actions});
    if(current.duplicate)return;
    if(inventory.count(role,itemID)<1)throw Error('战斗药品数量不足');
    coins(role,result,current.battle);inventory.change(role,itemID,-1);vitals(role,result);
    state.appendMedicine(role,id,{itemID,actions,coinsSpent:result.coinsSpent});
  });
  return response;
}
function finish(p,npcReward){
  const id=identity(p),actions=p.actionArr,battle=state.checkPrefix(store.get(),id,actions);
  if(battle.status==='settled')return duplicateResponse(state.settle(store.get(),id,{actions,usedItems:battle.paidItems,coinsSpent:battle.appliedCoins}).receipt,battle);
  // Seed and NPC are identity checks, never replacements for the frozen input.
  if(id.seed!==battle.seed||id.npcID!==battle.npcID)throw Error('战斗种子或对手与开战记录不一致');
  const result=replay.replay(battle.input,actions,{paidItems:battle.paidItems});
  let receipt;
  store.update(role=>{
    const current=state.checkPrefix(role,id,actions);
    coins(role,result,current);vitals(role,result);
    require('./consumables.cjs').restoreAfterBattle(role);
    let rewards={rewardArray:{},equipObj:{}};
    if(result.win){
      require('./instances.cjs').record(role,battle.npcID);
      require('./ordinary-tasks.cjs').recordWin(role,battle.npcID);
      require('./achievements.cjs').recordNpcWin(role,battle.npcID);
      rewards=npcReward(role,battle.npcID,false);
    }
    require('./rebirth.cjs').battleFinished(role,battle.npcID,result.win);
    receipt={eRet:1,win:result.win,localBattleID:battle.id,...rewards,
      localBattleResult:{win:result.win,escaped:result.escaped,round:result.round,
        hp:role.baseValueAy[27],hplimit:role.baseValueAy[28],mp:role.baseValueAy[29]}};
    state.settle(role,id,{actions,usedItems:result.usedItems,coinsSpent:result.coinsSpent,receipt});
  });
  return receipt;
}
function rpc(method,p,{npcReward}){
  if (method !== 'ReqSelfBattleInfo' && method !== 'CheckBattleResult' &&
      !(method === 'useItem' && p.localBattleID !== undefined)) return null;
  try {
    if (method === 'useItem') return medicine(p);
    const {dummies} = require('./edition.cjs');
    if (Number(p.npcID) === dummies?.rules.soloID) return dummies.solo(method,p);
    if (method === 'CheckBattleResult') return finish(p,npcReward);
    const response = start(p);
    if (response.eRet === 1) dummies?.cancel(store.roleID());
    return response;
  }
  catch(error){return {eRet:0,localBattleRejected:true,message:error.message};}
}
module.exports={rpc,publicRole};
