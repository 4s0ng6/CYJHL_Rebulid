const O = require("../original.cjs"),
  rt = require("../battle-runtime.cjs"),
  B = require("../config/battle-config.json").tables;
const battles = new Map();
const revisions=require('../battle/role-revisions.cjs');
const resume=require('./pve-resume.cjs');
const skills = require('../battle/skill-actions.cjs');
const {integer}=require('../consumable-quantity.cjs');
const rejected=p=>({eRet:0,localBattleRejected:true,localSpecialBattleID:p?.localSpecialBattleID,message:'角色已更新或战斗已替换，旧无量战斗已失效，请重新读档后再挑战'});
const matches=(f,p)=>f&&isCurrent(f)&&typeof p.localSpecialBattleID==='string'&&p.localSpecialBattleID===f.localSpecialBattleID;
function isCurrent(f){
  if(!f||f.failedTurnID)return false;
  if(!f.invalidatedByRoleRevision&&revisions.matches(f.roleRevisions))return true;
  f.invalidatedByRoleRevision=true;f.abandoned=true;f.bs.over=true;return false;
}
const {npcData} = require('../exploration/config.cjs');
function packed(id, data) {
  const n = data || B.npc[id];
  return [
    n.bili,
    n.shenfa,
    n.gengu,
    n.wuxing,
    n.exp,
    n.HP,
    n.MP,
    n.Attack,
    n.Hit,
    n.Defense,
    n.face,
    n.sex,
    n.Weapon,
    n.Equip,
    n.jineng,
    n.qinggong,
    n.neigong,
    n.AttributeType,
    n.Miss,
    n.AI,
    n.BreakDef,
    n.InterDamRes,
    0,
    n.HardModel,
    0,
    n.excess,
  ];
}
function status(bs) {
  // RogueBattleMgr consumes ten status slots plus the two form-change fields.
  // Read the active entities without enabling recording for other battles.
  const {entityA:a,entityB:b}=bs;
  return [
    a.hp.remaining, a.hp.limit, a.hp.finalValue,
    b.hp.remaining, b.hp.limit, b.hp.finalValue,
    a.mp.remaining, b.mp.remaining, a.sd.remaining, b.sd.remaining,
    bs.shapeshiftingNpcID || 0, bs.shapeState ? 1 : 0,
  ];
}
function openingSkill(role,value=0) {
  const id=integer(value);
  if(id===0)return 0;
  return [1982,1991].includes(id) && rt.player(role).getSkill(id) ? id : null;
}
function begin(roleID, run, id, requestedSkill,requestID) {
  const effects = require("./effects.cjs"),
    type = require("./state.cjs").trunk(run)?.type,
    isBoss = type === 4001 ? 1 : 0;
  if (run.mapData.fbz.length && !run.mapData.fbs.length)
    return { eRet: 0, message: "请先选择本层天象" };
  const outwitSkill=openingSkill(run.role,requestedSkill);
  if (outwitSkill===null)
    return { eRet: 0, message: "尚未获得对应特殊技能" };
  // RogueCrossStartUI offers the PVE opening on route battles and bosses.
  // Duels use ChallengeRoguePVP and its separate replay checks.
  if (outwitSkill===1991 && (run.isHide || ![1001,4001].includes(type)))
    return {eRet:0,message:'本场战斗无法使用探云手'};
  const floorBuff = run.mapData.fbs[0] || 0,
    weather = !isBoss && B.rogue_floorbuff[floorBuff];
  const opponent = npcData(id, run),
    seed = require("crypto").randomInt(1, 0x7fffffff),
    data = {
      ...rt.snapshot(run.role),
      ...(outwitSkill ? { outwitSkill } : {}),
      floorBuff,
      isBoss,
      eliteBuffs: run.mapData.mded[run.mapData.td.pId]?.[0] || [],
    },
    a = rt.player(run.role, {
      ...(outwitSkill ? { outwitSkill } : {}),
      rogueFloorBuffs: weather?.playerbuff || "0",
    }),
    b = rt.npc(id, { ...opponent, rogueFloorBuffs: weather?.enemybuff || "0" });
  b.battleID = id;
  b.serverNpcID = id;
  a.isBoss = b.isBoss = isBoss;
  const theftRates = require('./theft-fixture.cjs').opening(outwitSkill);
  require('../../client/rules/rogue-silver.js').deferTheft(a,theftRates);
  effects.applyElites(a, b, data.eliteBuffs);
  const bs = new (O.originalRequire("BattleSystemRogue"))(seed, a, b, false);
  const exchangeNpcArr = [];
  for (const next of B.npc[id].exchange_npc || []) {
    if (!B.npc[next]) continue;
    const form = npcData(next,run);
    const entity = rt.npc(next, { ...form, rogueFloorBuffs: weather?.enemybuff || "0" });
    entity.battleID = id;
    entity.serverNpcID = id;
    entity.isBoss = b.isBoss;
    effects.applyElites({ initBuffs: [] }, entity, data.eliteBuffs);
    entity.start(bs);
    bs.npcEntitys[next] = entity;
    exchangeNpcArr.push([...packed(next,form), next]);
  }
  const localSpecialBattleID=require('node:crypto').randomUUID();
  const fight = { bs, run, npcID: id, settled: false, startVitals:run.role.baseValueAy.slice(27,30),roleRevisions:revisions.capture([roleID]),localSpecialBattleID };
  fight.resume=resume.begin(fight);
  battles.set(String(roleID),fight);
  // Client starts the same original battle after loading its resources.
  bs.start();
  return {
    eRet: 1,
    localSpecialBattleID,localSpecialBattleRequestID:requestID,
    ...(theftRates ? {localTheftRates:theftRates} : {}),
    npcID: id,
    AttckData: data,
    npcArr: packed(id,opponent),
    exchangeNpcArr,
    randSeed: seed,
    attArr: status(bs),
  };
}
// The item page in RoguePanel only lists consumables valid in this mode.
function usableItem(f,id) {
  const item=B.item[id];
  if(item?.Type!==2 || item.fightlimit.length || ![2,3,6,25,23,24,33].includes(item.Effect))return false;
  const mode=O.originalRequire('BattleTypes').BattleTypes.ROGUE_PVE;
  return (!item.combat_type.length || item.combat_type.includes(mode+1)) &&
    Number.isSafeInteger(f.run.role.itemObj[id]) && f.run.role.itemObj[id]>0 &&
    f.bs.entityA.getItemCD(id)<=0;
}
function action(roleID, p) {
  const f = battles.get(String(roleID));
  if(!matches(f,p))return rejected(p);
  if (f.pvp) return {eRet:0,message:'对决行动须随战报一同结算'};
  if (f.settled || f.bs.over)
    return { eRet: 0, message: "当前探索战斗已结束" };
  const bs = f.bs,
    id = String(roleID),
    type = integer(p.action),
    param = p.paramID===undefined ? 0 : integer(p.paramID),
    useMp = p.paramID1===undefined ? 0 : integer(p.paramID1),
    coinsBefore = bs.entityA.coins;
  if (![0, 1, 2, 3, 13].includes(type) || !Number.isSafeInteger(param) || ![0,1].includes(useMp))
    return { eRet: 0, message:'战斗操作无效' };
  if (![0,13].includes(type) && bs.attacker!==bs.entityA)
    return {eRet:0,message:'尚未轮到我方行动'};
  if (bs.outwit && ![0,13].includes(type) && (type!==1 || bs.entityA.outwitSkill!==param))
    return {eRet:0,message:'请先完成开场暗算'};
  if (type === 1) {
    if ([1982,1991].includes(param) && !bs.outwit)
      return {eRet:0,message:'开场特殊技能只能使用一次'};
    const message=skills.validate(bs.entityA,param,bs.entityA.outwitSkill);
    if (message) return {eRet:0,message};
  }
  if(type===2 && !usableItem(f,param))return {eRet:0,message:'当前战斗不能使用该道具'};
  switch (type) {
    case 1:
      bs.castSkill(id, param, 0, useMp);
      break;
    case 2:
      f.run.role.itemObj[param]--;
      bs.usePotion(id, param);
      break;
    case 3:
      bs.breathe(id);
      break;
    case 13:
      bs.concede(id);
      break;
    default:
      bs.escape(id);
  }
  // The client needs the outgoing form's status and transition ID to animate
  // the change, while the saved run retains the new form after flush().
  const attArr = status(bs);
  bs.flush();
  const b = f.run.role.baseValueAy;
  b[27] = Math.max(0, bs.entityA.hp.remaining);
  b[28] = bs.entityA.hp.limit;
  b[29] = bs.entityA.mp.remaining;
  try {
    require("./commerce.cjs").changeCoins(f.run, bs.entityA.coins - coinsBefore);
    // The next action mutates the live fight before its journal write.
    // The last committed run must stay independent of that mutable copy.
    require("../store.cjs").update(r=>{r.rogueRun=resume.save(f,type===2?param:0);});
  } catch (error) {
    // The engine advanced past the committed turn. Discard it, retaining
    // only the ID that permits an immediate retry in this server process.
    battles.set(id,{failedTurnID:f.localSpecialBattleID});
    throw error;
  }
  return {
    eRet: 1,
    localSpecialBattleID:f.localSpecialBattleID,
    action: type,
    paramID: param,
    paramID1: useMp,
    paramID2: id,
    attArr,
    note: { rogueCh: { eco: { coins: b[35] } } },
  };
}
module.exports = { battles, begin, action, packed, npcData,isCurrent,rejected,matches,openingSkill,
  beginPvp:(id,run,p)=>require("./pvp.cjs").begin(id,run,battles,p),
  replayPvp:(id,p)=>require("./pvp.cjs").replay(id,p,battles) };
