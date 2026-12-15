const rt=require('../battle-runtime.cjs'),O=require('../original.cjs'),store=require('../store.cjs'),T=require('./state.cjs');
const battles=new Map();
const revisions=require('../battle/role-revisions.cjs');
const skillActions=require('../battle/skill-actions.cjs');
const rejected=p=>({eRet:0,localBattleRejected:true,localSpecialBattleID:p?.localSpecialBattleID,message:'角色已更新或战斗已替换，旧福地战斗已失效，请重新读档后再挑战'});
const matches=(f,p)=>f&&isCurrent(f)&&typeof p.localSpecialBattleID==='string'&&p.localSpecialBattleID===f.localSpecialBattleID;
function isCurrent(f){
  if(!f)return false;
  if(!f.invalidatedByRoleRevision&&revisions.matches(f.roleRevisions))return true;
  f.invalidatedByRoleRevision=true;f.abandoned=true;f.bs.over=true;return false;
}
function status(bs){O.originalRequire('Flags').recordEnabled=true;return [...O.originalRequire('BattleInfoRecorder').getStatus(bs.entityA,bs.entityB).playerInfos.slice(0,8),bs.entityA.battleID,bs.entityB.battleID];}
function prepare(role,p){
  const run=role.towerRun,floor=Number(p.lv)||run.activeEventFloor||run.floor,n=run.nodes[floor],id=Number(p.npcID),event=T.B.lh_event[n?.eventID];
  if(!n)return {eRet:2};
  const eventFight=n.s&&event?.type===11&&!n.eventDone&&!n.eventBattleWon&&event.parameter[1]===id;
  if(!eventFight&&(n.s||n.id!==id))return {eRet:2};
  if(eventFight)return require('./rewards.cjs').unavailable(event.reward);
  const current=battles.get(String(role.roleID));if(current&&isCurrent(current)&&!current.bs.over&&!current.settled)return {eRet:2};
  const stamina=require('./stamina.cjs');
  if(stamina.read(run).muscle<1)return {eRet:2,...stamina.read(run)};
  const data=T.battleData(role),level=eventFight?event.parameter[2]:n.l;
  const enemy=T.npcData(role,id,floor,level);
  return {run,floor,n,id,eventFight,data,enemy,level};
}
function begin(role,p){
  const prepared=prepare(role,p);if(Object.hasOwn(prepared,'eRet'))return prepared;
  const {run,floor,n,id,eventFight,data,enemy}=prepared;
  if(enemy.fightarray.some(id=>T.B.fightarray[id]))return {eRet:1,towerMultiStart:1,npcID:id,lv:floor,...require('./stamina.cjs').read(run)};
  const a=rt.player(role,data),seed=require('node:crypto').randomInt(1,0x7fffffff);
  const b=rt.npc(id,enemy);
  b.battleID=id===Number(a.battleID)?id+1:id;
  const bs=require('../pvp-partners.cjs').attach(new(O.originalRequire('BattleSystem'))(seed,a,b,0));
  const localSpecialBattleID=require('node:crypto').randomUUID();
  battles.set(String(role.roleID),{bs,owner:a,party:bs.entityAs.length?bs.entityAs:[a],npcID:id,floor,eventFight,settled:false,roleRevisions:revisions.capture([role.roleID]),localSpecialBattleID});bs.start();
  store.update(r=>require('./stamina.cjs').spend(r.towerRun));
  return {eRet:1,localSpecialBattleID,localSpecialBattleRequestID:p.localSpecialBattleRequestID,npcID:id,AttckData:data,npcArr:require('../rogue/battle.cjs').packed(id,enemy),randSeed:seed,gold:20*2**run.revives,reviveCount:run.revives,attArr:status(bs),...require('./stamina.cjs').read(store.get().towerRun)};
}
function action(role,p){
  const f=battles.get(String(role.roleID));if(!matches(f,p))return rejected(p);if(f.bs.over||f.settled)return {eRet:2};
  const bs=f.bs,actor=bs.getPlayer(p.paramID2||bs.entityA.battleID);
  if(actor!==bs.entityA||!f.party.includes(actor))return {eRet:2};
  const id=String(actor.battleID),skill=Number(p.paramID)||actor.attackSkillEquipped;
  const action=Number(p.action);
  if(action===1&&skillActions.validate(actor,skill))return {eRet:2};
  if(action===2){const item=Number(p.paramID),temporary=!(role.itemObj[item]>0)&&T.B.lh_temporary[item];const bag=temporary?role.towerRun.items:role.itemObj;if(!(bag[item]>0))return {eRet:2};store.update(r=>{if(temporary)r.towerRun.items[item]--;else r.itemObj[item]--;});bs.usePotion(id,item);}
  else if(action===1)bs.castSkill(id,skill,0,Number(p.paramID1)||0);
  else if(action===3)bs.breathe(id);
  else if(action===6){if(String(p.paramID)!==id||!f.party.some(e=>String(e.battleID)===String(p.paramID1)))return {eRet:2};bs.switchPlayer(String(p.paramID),String(p.paramID1));}
  else if(action===0)bs.escape(id);
  else return {eRet:2};
  const attArr=status(bs);bs.flush();
  store.update(r=>{r.baseValueAy[27]=Math.max(1,f.owner.hp.remaining);r.baseValueAy[28]=f.owner.hp.limit;r.baseValueAy[29]=f.owner.mp.remaining;});
  return {eRet:1,localSpecialBattleID:f.localSpecialBattleID,action,paramID:action===6?p.paramID:action===1?skill:Number(p.paramID)||0,paramID1:p.paramID1,paramID2:id,attArr};
}
function settle(role,p){
  const f=battles.get(String(role.roleID));if(!matches(f,p))return rejected(p);if(f.settled||!f.bs.over||f.npcID!==Number(p.npcID))return {eRet:2};
  const win=won(f);
  if(win&&f.eventFight)return require('./rewards.cjs').unavailable(T.B.lh_event[role.towerRun?.nodes[f.floor]?.eventID]?.reward);
  return finish(role,f,win);
}
function finish(role,f,win,recoverVitals=!!f.owner){
  // Group rooms validate their participants before this shared reward helper.
  // Every external single battle settlement already passes matches above.
  if((f.localSpecialBattleID||f.roleRevisions)&&!isCurrent(f))return rejected(f);
  if(f.settled)return {eRet:2};
  // Also protect event sessions created before this guard, including group
  // rooms that finish through this helper. Leaving the tower remains available.
  if(win&&f.eventFight)return require('./rewards.cjs').unavailable(T.B.lh_event[role.towerRun?.nodes[f.floor]?.eventID]?.reward);
  // A sweep may already have cleared this floor while the battle was open.
  // Single and formation battles share the persisted completion flag.
  const node=role.towerRun?.nodes[f.floor];
  if(win&&(!node||node.s))return {eRet:2};
  const awardObj={};
  const rewardArray={};
  store.update(r=>{
    // An explicit result also ends a tower defeat that could still be revived.
    if(recoverVitals)require('../consumables.cjs').restoreAfterBattle(r,true);
    const run=r.towerRun;
    if(win){const n=run.nodes[f.floor];n.s=1;r.tower||={floor:0};r.tower.floor=Math.max(r.tower.floor,f.floor);const [dust,exp,potential,coins]=T.B.lh_level[f.floor].dust;for(const[id,n]of [[5,dust],[4002,exp],[4003,potential],[4001,coins]]){T.grant(r,id,n);awardObj[id]=n;}}
  });
  f.settled=true;
  const saved=store.get();
  return {eRet:1,localSpecialBattleID:f.localSpecialBattleID,npcID:f.npcID,win:win?1:0,awardObj,rewardArray,hp:saved.baseValueAy[27],hplimit:saved.baseValueAy[28],mp:saved.baseValueAy[29],...require('./stamina.cjs').read(saved.towerRun)};
}
function revive(role,p){
  const f=battles.get(String(role.roleID));
  if(!matches(f,p))return rejected(p);
  if(!f||!f.bs.over||f.settled||f.bs.esced||won(f))return {eRet:3};
  if(Number(p.flag)!==1)return {eRet:3};
  const count=role.towerRun.revives,cost=20*2**count;if(count>=10)return {eRet:3};if(role.curGold<cost)return {eRet:2};
  store.update(r=>{r.curGold-=cost;r.towerRun.revives++;});f.bs.revive(String(role.roleID),p.battleID||0);
  return {eRet:1,localSpecialBattleID:f.localSpecialBattleID,roleID:role.roleID,battleID:p.battleID||0,gold:20*2**(count+1),reviveCount:count+1};
}
function won(f){return !f.bs.esced&&f.party.some(e=>String(e.battleID)===String(f.bs.finTarget));}
module.exports={battles,prepare,begin,action,settle,finish,revive};
