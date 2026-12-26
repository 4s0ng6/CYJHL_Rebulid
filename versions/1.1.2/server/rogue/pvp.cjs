const {highestSkillLevel}=require('../martial-evaluation.cjs');
const rt=require('../battle-runtime.cjs'),O=require('../original.cjs'),store=require('../store.cjs'),R=require('./state.cjs');
const skills=require('../battle/skill-actions.cjs');
const {integer}=require('../consumable-quantity.cjs');
function opponent(roleID,run) {
  if(run.pvpOpponent){
    const ghost=structuredClone(run.pvpOpponent);
    // Older mirrors were marked at creation. A missing realm on a historical
    // player snapshot is only a display issue and must not change its loot.
    ghost.isRogueMirror ??= ghost.realmUnknown===true;
    if(ghost.serverID===undefined)ghost.realmUnknown=true;
    return ghost;
  }
  const registry=require('./node-players.cjs'),candidates=registry.candidates(roleID,run),bots=registry.settings().filter(id=>Number(id)!==Number(roleID));
  const source=candidates.length?R.pick(candidates):bots.length?store.withRole(R.pick(bots),()=>store.get()):null;
  const ghost=structuredClone(source||run.role);
  ghost.roleID=900000001;
  ghost.isRogueMirror=!source;
  if(ghost.isRogueMirror){ghost.baseValueAy[1]='天机试炼者';ghost.realmUnknown=true;}
  ghost.aiSetData=source?.playerAI?.data||source?.aiSetData||[];
  store.update(r=>{if(r.rogueRun)r.rogueRun.pvpOpponent=ghost;});
  run.pvpOpponent=ghost;
  return ghost;
}
function begin(roleID,run,battles,p={}) {
  if (R.trunk(run)?.type!==6001 || !run.mapData.td.fs || run.mapData.ps.includes(run.mapData.td.pId)) return {eRet:0,message:'当前不是对决关卡'};
  if(run.mapData.fbz.length&&!run.mapData.fbs.length)return {eRet:0,message:'请先选择本层天象'};
  const outwitSkill=require('./battle.cjs').openingSkill(run.role,p.outwitSkill);
  if(outwitSkill===null)return {eRet:0,message:'尚未获得对应暗算技能'};
  const ghost=opponent(roleID,run);
  const seed=require('crypto').randomInt(1,0x7fffffff),floorBuff=run.mapData.fbs[0]||0,weather=R.B.rogue_floorbuff[floorBuff];
  const theftRates=require('./theft-fixture.cjs').opening(outwitSkill);
  const attackRole=structuredClone(run.role),enemyRole=structuredClone(ghost),bs=create(attackRole,enemyRole,seed,floorBuff,outwitSkill,theftRates);
  const localSpecialBattleID=require('node:crypto').randomUUID();
  battles.set(String(roleID),{bs,run,attackRole,enemyRole,floorBuff,outwitSkill,theftRates,startCoins:bs.entityA.coins,npcID:run.mapData.td.n,settled:false,pvp:true,startVitals:run.role.baseValueAy.slice(27,30),seed,roleRevisions:require('../battle/role-revisions.cjs').capture([roleID]),localSpecialBattleID});
  return {eRet:1,localSpecialBattleID,localSpecialBattleRequestID:p.localSpecialBattleRequestID,randSeed:seed,
    ...(theftRates?{localTheftRates:theftRates.slice()}:{}),
    AttckData:{...rt.snapshot(run.role),...(outwitSkill?{outwitSkill}:{}),floorBuff,isBoss:0},EnemyData:rt.snapshot(ghost)};
}
function create(attackRole,enemyRole,seed,floorBuff,outwitSkill=0,theftRates){
  const weather=R.B.rogue_floorbuff[floorBuff],a=rt.player(attackRole,{...(outwitSkill?{outwitSkill}:{}),rogueFloorBuffs:weather?.playerbuff||'0'}),b=rt.player(enemyRole,{rogueFloorBuffs:weather?.enemybuff||'0'});
  a.roguePvpDmg=b.roguePvpDmg=true;b.hp.init();b.mp.init();b.initialHp=b.hp.remaining;b.initialHpLimit=b.hp.limit;b.auto=true;
  require('../../client/rules/rogue-silver.js').deferTheft(a,theftRates);
  // RogueBattleMgr sets roguePvpDmg on both entities and keeps the regular
  // defence and hit formulas. The generic arena flag changes those formulas.
  const bs=new (O.originalRequire('BattleSystem'))(seed,a,b,false);bs.start();return bs;
}
function replay(roleID,p,battles) {
  const f=battles.get(String(roleID));
  if(!require('./battle.cjs').matches(f,p))return require('./battle.cjs').rejected(p);
  if(!f?.pvp||f.settled||p.seed!==f.seed||!Array.isArray(p.actionArr)||p.actionArr.length>1000)return {eRet:0,message:'对决记录无效'};
  const replayInput=JSON.stringify(p.actionArr);
  // A verified replay may wait for its durable reward transaction to succeed.
  if(f.replayed)return f.replayInput===replayInput?{eRet:1}:{eRet:0,message:'对决记录与待结算记录不符'};
  const bs=create(f.attackRole,f.enemyRole,f.seed,f.floorBuff,f.outwitSkill,f.theftRates);
  const types=O.originalRequire('BtActionType').BtActionType||O.originalRequire('BtActionType');
  let spentCoins=0;
  for(const action of p.actionArr) {
    if(bs.over)return {eRet:0,message:'对决结束后不能继续行动'};
    if(!action || integer(action.id)!==Number(roleID))return {eRet:0,message:'对决行动角色无效'};
    if(String(bs.attacker.battleID)!==String(roleID)&&![types.CONCEDE,types.ESC].includes(action.t))return {eRet:0,message:'尚未轮到我方行动'};
    const coinsBefore=bs.entityA.coins;
    switch(action.t){
      case types.SKILL: {
        const skillID=integer(action.skillID),isOutwit=[1982,1991].includes(skillID);
        if(![undefined,false,true,0,1].includes(action.useMp))return {eRet:0,message:'对决内力参数无效'};
        const wrongOpening=bs.outwit&&skillID!==f.outwitSkill;
        const unavailableOutwit=isOutwit&&(!bs.outwit||skillID!==f.outwitSkill);
        if(wrongOpening||unavailableOutwit||skills.validate(bs.entityA,skillID,f.outwitSkill))
          return {eRet:0,message:'武学不可用'};
        bs.castSkill(String(roleID),skillID,0,action.useMp?1:0);
        break;
      }
      case types.BREATHE:if(bs.outwit)return {eRet:0,message:'请先完成开场暗算'};bs.breathe(String(roleID));break;
      case types.CONCEDE:bs.concede(String(roleID));break;
      case types.ESC:bs.escape(String(roleID));break;
      default:return {eRet:0,message:'对决行动类型无效'};
    }
    bs.flush();
    spentCoins+=Math.max(0,coinsBefore-bs.entityA.coins);
  }
  if(!bs.over)return {eRet:0,message:'对决尚未结束'};
  require('./commerce.cjs').changeCoins(f.run,bs.entityA.coins-f.startCoins,spentCoins);
  f.bs=bs;f.replayed=true;f.replayInput=replayInput;const b=f.run.role.baseValueAy;b[27]=Math.max(0,bs.entityA.hp.remaining);b[28]=bs.entityA.hp.limit;b[29]=bs.entityA.mp.remaining;
  return {eRet:1};
}
module.exports={begin,replay,opponent};
module.exports.appearance=function(role) {
  const b=role.baseValueAy,e=rt.player(role),item=slot=>R.B.item[role.equipments[slot]];
  return {roleID:role.roleID,roleName:b[1],roleSex:b[3],roleHead:item(8)?.equip||0,roleBody:item(9)?.equip||0,roleWeapon:role.equipments[1]||0,roleTitle:0,roleSchool:b[23],roleSkillLevel:highestSkillLevel(role),baseGengu:e.baseGengu,numDeaths:b[41],appearBase:b[21],totalGameTime:b[36],NumStuffed:10000+e.numStuffed};
};
