// Deterministic ordinary NPC replay. Inputs come from a persisted server battle
// session; never build them from CheckBattleResult or from the current role.
const runtime=require('./battle-runtime.cjs'),O=require('./original.cjs');
const skillActions=require('./battle/skill-actions.cjs');
const B=require('./config/battle-config.json').tables;
const calculationVersion=()=>require('./grasp-policy.cjs').replay().VERSION;
const ACTIONS=Object.freeze({ESC:0,SKILL:1,ITEM:2,BREATHE:3,CONCEDE:4,AUTO:5,SWITCH:6});
const MAX_ACTIONS=10000,MAX_TURNS=20000;
function error(message){const e=new Error(message);e.code='SOLO_REPLAY_INVALID';return e;}
function deepFreeze(value){if(value&&typeof value==='object'){for(const child of Object.values(value))deepFreeze(child);Object.freeze(value);}return value;}
function freeze({playerData,npcData,seed,npcID}={}) {
  if(!playerData||!Array.isArray(playerData.baseValueAy)||!playerData.skillMap||!Number.isSafeInteger(Number(playerData.roleID))||Number(playerData.roleID)<1)throw error('战斗玩家快照无效');
  if(!Number.isSafeInteger(npcID)||npcID<1||!npcData||Number(npcData.NpcID)!==npcID||!B.npc[npcID])throw error('战斗 NPC 快照无效');
  if(!Number.isSafeInteger(seed)||seed<0)throw error('战斗随机种子无效');
  // Freeze the actual JSON wire shape: optional undefined object fields are
  // omitted, while sparse array slots become null on the native HTTP path.
  const wire=JSON.stringify({version:1,calculationVersion:calculationVersion(),playerData,npcData,seed,npcID},(_key,value)=>{
    if(typeof value==='number'&&!Number.isFinite(value)||['function','symbol','bigint'].includes(typeof value))throw error('战斗快照含无效数据');
    return value;
  });
  return deepFreeze(JSON.parse(wire));
}
function npcSnapshot(npcID,data) {
  const template=B.npc[npcID];if(!template||!data)throw error('战斗 NPC 快照无效');
  // Exact B1v1Base.generateNpcData(rogue/battle.packed(...)) projection. Packed
  // slots 22 (meridian level) and 24 (weapon coefficient) are currently zero.
  const result={NpcID:npcID,NpcName:template.NpcName,ModelID:template.ModelID,Type:template.Type,Camp:template.Camp};
  for(const key of ['bili','shenfa','gengu','wuxing','exp','HP','MP','Attack','Hit','Miss','Defense','face','sex','Weapon','Equip','AI','jineng','qinggong','neigong','AttributeType','BreakDef','InterDamRes','HardModel'])result[key]=structuredClone(data[key]);
  result.fistSkill=B.skill[result.jineng[0]].Type===4?[...result.jineng]:[1,result.jineng[1]];
  for(const key of ['fistCo','swordCo','bladeCo','stickCo','whipCo','hiddenCo'])result[key]=0;
  if(data.excess)result.excess=data.excess;
  result.skillID2Level=require('./npc-skills.cjs')(result);
  return result;
}
function freezeRole(role,npcID,seed) {
  const playerData=runtime.snapshot(role);if(B.npc[npcID]?.Type===111)playerData.getargetType=1;
  return freeze({playerData,npcData:npcSnapshot(npcID,require('./npc-data.cjs').normal(role,npcID)),npcID,seed});
}
function recording(fn){const flags=O.originalRequire('Flags'),old=flags.recordEnabled;flags.recordEnabled=true;try{return fn();}finally{flags.recordEnabled=old;}}
function create(input) {
  if(input?.version!==1)throw error('战斗快照版本未支持');
  if(input.calculationVersion!==calculationVersion())throw error('该战斗使用旧计算规则，请重新进入战斗；已保存角色数据保留');
  const frozen=input.playerData?.localModules, current=require('./module-settings.cjs').snapshot();
  if(frozen&&frozen.revision!==current.revision)
    throw error('服务器玩法模块已切换，请重新进入战斗');
  const snapshot=freeze(input),{utils,BattleSystem}=runtime.init();
  return recording(()=>{
    const data=structuredClone(snapshot.playerData);if(B.npc[snapshot.npcID].Type===111)data.getargetType=1;utils.parsePlayerData(data);
    const a=utils.createPlayerBattleEntity(data);a.itemSkills=data.itemSkill||[];a.name=O.originalRequire('LangMgr').getText('10562');
    const npcData=structuredClone(snapshot.npcData),b=new(O.originalRequire('NpcBattleEntity'))();npcData.Camp=B.npc[snapshot.npcID].Camp;
    utils.initRivalEntity(b,npcData);b.battleID=snapshot.npcID!=a.battleID?snapshot.npcID:snapshot.npcID+1;
    const bs=new BattleSystem(snapshot.seed,a,b,0),partners=require('./pvp-partners.cjs');
    const partnerA=partners.create(a),partnerB=partners.create(b);
    if(partnerA||partnerB){bs.addEntityAs([a,...(partnerA?[partnerA]:[])]);bs.addEntityBs([b,...(partnerB?[partnerB]:[])]);if(a.godBonus&&partnerA)partnerA.fdmgBonus.addFinalBonus(a.godBonus);}
    const turnEnds=bs.turnEnds;
    bs.localSolo={input:snapshot,player:a,npc:b,usedItems:[],steps:0,turnSteps:0,initialCoins:Number(a.coins)||0};
    bs.turnEnds=function(...args){if(++this.localSolo.turnSteps>MAX_TURNS)throw error('战斗回合超过重演上限');return turnEnds.apply(this,args);};
    bs.start();bs.flush();return bs;
  });
}
function availableItem(actor,itemID) {
  const item=B.item[itemID];
  // The source table stores combat_type as arrays; native UI uses == 0 / == 2.
  if(!item||item.Type!==2||![2,3,6,23,24,25,33].includes(item.Effect)||item.fightlimit?.length||![0,2].includes(Number(item.combat_type)))return false;
  if(actor.getItemCD(itemID)>0)return false;
  switch(item.Effect){
    case 2:return actor.hp.remaining<actor.hp.limit;
    case 3:return actor.mp.remaining<actor.mp.limit;
    case 6:return actor.hp.limit<actor.hp.finalValue;
    case 23:return actor.hp.limit<actor.hp.finalValue||actor.hp.remaining<actor.hp.finalValue||actor.mp.remaining<actor.mp.limit;
    case 25:return actor.hp.remaining<actor.hp.limit||actor.mp.remaining<actor.mp.finalValue;
    default:return true;
  }
}
function step(bs,action,{paidItems=[],outwit=0}={}) {
  if(!action||Array.isArray(action)||!Number.isInteger(action.t)||!Object.values(ACTIONS).includes(action.t))throw error('战斗动作类型无效');
  if(!bs.localSolo||bs.over)throw error('战斗已结束');
  if(++bs.localSolo.steps>MAX_ACTIONS)throw error('战斗动作超过重演上限');
  const actor=bs.entityA,id=String(action.id);
  if(!['number','string'].includes(typeof action.id)||id!==actor.battleID||id!==bs.attacker.battleID||!actor.inTurn||actor.isDead||actor.hp.remaining<=0)throw error('战斗行动角色或回合无效');
  return recording(()=>{
    switch(action.t){
      case ACTIONS.SKILL:{
        const skillID=action.skillID,cfg=B.skill[skillID];
        if(!Number.isSafeInteger(skillID)||!cfg||action.useMp!==undefined&&![true,false,0,1].includes(action.useMp))throw error('战斗技能参数无效');
        const message=skillActions.validate(actor,skillID,outwit);if(message)throw error(message);
        bs.castSkill(id,skillID,0,action.useMp);break;
      }
      case ACTIONS.ITEM:{
        const itemID=action.itemID,index=bs.localSolo.usedItems.length;
        if(!Number.isSafeInteger(itemID)||!availableItem(actor,itemID))throw error('战斗道具不可用或仍在冷却');
        if(!Array.isArray(paidItems)||paidItems[index]!==itemID)throw error('战斗道具缺少对应已付款凭证');
        bs.usePotion(id,itemID);bs.localSolo.usedItems.push(itemID);break;
      }
      case ACTIONS.BREATHE:
        if(actor.hp.remaining>=actor.hp.limit||actor.mp.remaining<=0)throw error('当前不能打坐恢复');
        bs.breathe(id);break;
      case ACTIONS.CONCEDE:bs.concede(id);break;
      case ACTIONS.AUTO:bs.autoAction(id);break;
      case ACTIONS.ESC:bs.escape(id);break;
      case ACTIONS.SWITCH:{
        if(!['number','string'].includes(typeof action.newId))throw error('伙伴切换目标无效');
        const target=bs.entityAs.find(entity=>entity.battleID===String(action.newId));
        if(!target||target===actor||target.isDead||target.hp.remaining<=0||actor.switchCD>0||target.switchCD>0||target.isPartner&&target.frequency<=0)throw error('伙伴尚不可切换');
        bs.switchPlayer(id,target.battleID);break;
      }
    }
    // BtScPanelBase.flushPlayCache runs after every native input. Besides
    // returning animation data, flush clears per-play damage accumulators.
    bs.flush();
  });
}
function result(bs) {
  const own=bs.localSolo.player,npc=bs.localSolo.npc;
  const result={complete:!!bs.over,win:!!bs.over&&!bs.esced&&String(bs.finTarget)===own.battleID,escaped:!!bs.esced,
    round:bs.turn,hp:own.hp.remaining,hplimit:own.hp.limit,hpmax:own.hp.finalValue,mp:own.mp.remaining,
    aDmgReceived:own.totalDmgReceived,bDmgReceived:npc.totalDmgReceived,usedItems:[...bs.localSolo.usedItems],usedItemCount:bs.localSolo.usedItems.length,
    coinsSpent:bs.localSolo.initialCoins-(Number(own.coins)||0),actingID:bs.attacker.battleID,playerID:bs.entityA.battleID};
  for(const key of ['round','hp','hplimit','hpmax','mp','aDmgReceived','bDmgReceived','coinsSpent'])if(!Number.isFinite(result[key]))throw error('战斗重演产生无效数值');
  return result;
}
function replay(input,actions,{paidItems=[],requireComplete=true,allowUnusedPaidItems=false}={}) {
  if(!Array.isArray(actions)||actions.length>MAX_ACTIONS||!Array.isArray(paidItems)||paidItems.length>MAX_ACTIONS||paidItems.some(id=>!Number.isSafeInteger(id)||id<1))throw error('战斗操作记录无效');
  const bs=create(input);
  try{
    for(const action of actions)step(bs,action,{paidItems});
    const output=result(bs);
    if(requireComplete&&!output.complete)throw error('战斗操作记录尚未结束');
    if(!allowUnusedPaidItems&&output.usedItems.length!==paidItems.length)throw error('战斗道具付款与操作记录不一致');
    return output;
  }finally{bs.end();}
}
module.exports={freeze,freezeRole,npcSnapshot,create,step,result,replay,availableItem,get calculationVersion(){return calculationVersion();},ACTIONS,MAX_ACTIONS};
