const O = require("../original.cjs"),
  rt = require("../battle-runtime.cjs"),
  B = require("../config/battle-config.json").tables;
const battles = new Map();
const revisions=require('../battle/role-revisions.cjs');
const rejected=p=>({eRet:0,localBattleRejected:true,localSpecialBattleID:p?.localSpecialBattleID,message:'角色已更新或战斗已替换，旧无量战斗已失效，请重新读档后再挑战'});
const matches=(f,p)=>f&&isCurrent(f)&&typeof p.localSpecialBattleID==='string'&&p.localSpecialBattleID===f.localSpecialBattleID;
function isCurrent(f){
  if(!f)return false;
  if(!f.invalidatedByRoleRevision&&revisions.matches(f.roleRevisions))return true;
  f.invalidatedByRoleRevision=true;f.abandoned=true;f.bs.over=true;return false;
}
function npcData(id, run) {
  const n=structuredClone(B.npc[id]);
  if (run) for(const line of B.rogue_level[run.levelId].level_buff.split("|")) {
    const [type,value]=line.split(",").map(Number),field={1:"HP",2:"MP",3:"Attack",4:"Hit",5:"Miss",12:"Defense"}[type];
    if(field)n[field]=Math.floor(n[field]*(1+value));
    if(type===10)for(const key of ["jineng","qinggong","neigong"])if(n[key]?.length>1)n[key][1]=Math.max(1,n[key][1]+value);
  }
  return n;
}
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
  O.originalRequire("Flags").recordEnabled = true;
  const arr = O.originalRequire("BattleInfoRecorder")
    .getStatus(bs.entityA, bs.entityB)
    .playerInfos.slice(0, 10);
  return [...arr, bs.shapeshiftingNpcID || 0, bs.shapeState ? 1 : 0];
}
function begin(roleID, run, id, outwitSkill = 0,requestID) {
  const effects = require("./effects.cjs"),
    isBoss = require("./state.cjs").trunk(run)?.type === 4001 ? 1 : 0;
  if (run.mapData.fbz.length && !run.mapData.fbs.length)
    return { eRet: 0, message: "请先选择本层天象" };
  const known = rt.player(run.role);
  if (
    outwitSkill &&
    (![1982, 1991].includes(outwitSkill) || !known.getSkill(outwitSkill))
  )
    return { eRet: 0, message: "尚未获得对应特殊技能" };
  const floorBuff = run.mapData.fbs[0] || 0,
    weather = !isBoss && B.rogue_floorbuff[floorBuff];
  const seed = require("crypto").randomInt(1, 0x7fffffff),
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
    b = rt.npc(id, { ...npcData(id, run), rogueFloorBuffs: weather?.enemybuff || "0" });
  b.battleID = id;
  b.serverNpcID = id;
  a.isBoss = b.isBoss = isBoss;
  effects.applyElites(a, b, data.eliteBuffs);
  const bs = new (O.originalRequire("BattleSystemRogue"))(seed, a, b, false);
  const exchangeNpcArr = [];
  for (const next of B.npc[id].exchange_npc || []) {
    if (!B.npc[next]) continue;
    const entity = rt.npc(next, { ...npcData(next, run), rogueFloorBuffs: weather?.enemybuff || "0" });
    entity.battleID = id;
    entity.serverNpcID = id;
    entity.isBoss = b.isBoss;
    effects.applyElites({ initBuffs: [] }, entity, data.eliteBuffs);
    entity.start(bs);
    bs.npcEntitys[next] = entity;
    exchangeNpcArr.push([...packed(next,npcData(next,run)), next]);
  }
  const localSpecialBattleID=require('node:crypto').randomUUID();
  battles.set(String(roleID), { bs, run, npcID: id, settled: false, startVitals:run.role.baseValueAy.slice(27,30),roleRevisions:revisions.capture([roleID]),localSpecialBattleID });
  // Client starts the same original battle after loading its resources.
  bs.start();
  return {
    eRet: 1,
    localSpecialBattleID,localSpecialBattleRequestID:requestID,
    npcID: id,
    AttckData: data,
    npcArr: packed(id,npcData(id,run)),
    exchangeNpcArr,
    randSeed: seed,
    attArr: status(bs),
  };
}
function action(roleID, p) {
  const f = battles.get(String(roleID));
  if(!matches(f,p))return rejected(p);
  if (!f || f.settled || f.bs.over)
    return { eRet: 0, message: "当前探索战斗已结束" };
  const bs = f.bs,
    id = String(roleID),
    param =
      Number(p.paramID) ||
      (Number(p.action) === 1 ? bs.entityA.attackSkillEquipped : 0),
    coinsBefore = bs.entityA.coins;
  if (![0, 1, 2, 3, 13].includes(Number(p.action))) return { eRet: 0 };
  if (
    Number(p.action) === 1 &&
    (!bs.entityA.getSkill(param) || !bs.entityA.isUltimateSkillAvailable(param))
  )
    return { eRet: 0, message: "绝招不可用" };
  if (Number(p.action) === 2 && !(f.run.role.itemObj[param] > 0))
    return { eRet: 0 };
  if (
    Number(p.action) === 1 &&
    [1982, 1991].includes(param) &&
    (!bs.outwit || bs.entityA.outwitSkill !== param)
  )
    return { eRet: 0, message: "开场特殊技能只能使用一次" };
  switch (Number(p.action)) {
    case 1:
      bs.castSkill(id, param, 0, Number(p.paramID1) || 0);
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
  const gainedCoins = Math.max(0, (bs.entityA.coins || 0) - (coinsBefore || 0));
  b[35] += gainedCoins;
  require("../store.cjs").update((r) => {
    r.rogueRun = f.run;
  });
  return {
    eRet: 1,
    localSpecialBattleID:f.localSpecialBattleID,
    action: Number(p.action),
    paramID: param,
    paramID1: Number(p.paramID1) || 0,
    paramID2: id,
    attArr,
    note: { rogueCh: { eco: { coins: b[35] } } },
  };
}
module.exports = { battles, begin, action, packed, npcData,isCurrent,rejected,matches,
  beginPvp:(id,run,p)=>require("./pvp.cjs").begin(id,run,battles,p),
  replayPvp:(id,p)=>require("./pvp.cjs").replay(id,p,battles) };
