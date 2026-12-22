const {completionRequired} = require('../../client/rules/compatibility.js');
const crypto = require("crypto"),
  store = require("../store.cjs"),
  teams = require("../teams.cjs"),
  rt = require("../battle-runtime.cjs"),
  T = require("../config/tables.json"),
  B = require("../config/battle-config.json").tables;
const {dummies:training} = require('../edition.cjs');
const hell=require('../shengyuan-hell.cjs');
const playback=require('./group-speed.cjs');
const queue=require('./group-queue.cjs');
const normalNPC=require('../normal-multiplayer.cjs');
const towerMultiplayer=require('../tower/multiplayer.cjs');
const towerState=require('../tower/state.cjs');
const roomIdentity=require('./role-revisions.cjs'),groupRooms=require('./group-rooms.cjs');
const changedRole=()=>({eRet:0,localBattleRejected:true,message:'战斗或角色属性、轮次已更新，请重新读档后发起战斗'});
// Reject a command from an earlier instance before inspecting the current room.
const accepts=(g,p)=>typeof p.localGroupBattleID==='string'&&p.localGroupBattleID===g.id&&groupRooms.valid(g);
const fail = (message) => ({ eRet: 0, message }),
  role = (id) => store.withRole(id, () => store.get()),
  status = (e) => [
    Math.max(0, e.hp.remaining),
    e.hp.limit,
    e.mp.remaining,
    e.sd.remaining,
  ];
function skillMap(e, r, shared) {
  const map = Object.fromEntries(
    [
      ...new Set([
        e.attackSkillEquipped,
        e.fistSkillEquipped,
        e.qingongSkillID,
        e.neigongSkillID,
        ...(e.shengyuanArts || []).flatMap(({school,moves}) => [school,...moves]),
        ...e.getCurrentUltimateSkills(),
        ...e.fistUltimateSkills,
        ...(e.itemSkills || []),
        ...(e.ais || []).flatMap((id) =>
          B.ai[id]?.event === 1 ? [B.ai[id].data2] : [],
        ),
        e.partnerSkillId,
      ]),
    ]
      .filter((id) => id && T.skill[id])
      .map((id) => [id, e.getSkillLv(id) || 1]),
  );
  if (r)
    Object.assign(map, {
      name: encodeURI(shared ? require('../realms.cjs').roleLabel(r) : r.baseValueAy[1]),
      weapToSkinData: structuredClone(e.weapToSkinData || {}),
      partnerId: e.partnerId,
      partnerSkillId: e.partnerSkillId,
      friendSkillId: e.friendSkillId,
      bliss: e.bliss,
      blissGrow: e.blissGrow,
      partner2Id: e.partner2Id,
    });
  return map;
}
function row(e, r, x, y, npcID = 0, partner = null, shared = false) {
  const itemID =
    r &&
    (r.inheritObj?.[r.equipments[1]]?.[0] ||
      (r.PlayerEquip[r.equipments[1]]?.[0] === 2
        ? r.PlayerEquip[r.equipments[1]][1]
        : r.equipments[1]) ||
      0);
  const renderSkills = skillMap(e, r, shared);
  return [
    ...status(e).slice(0, 2),
    e.hp.finalValue,
    e.mp.remaining,
    e.mp.finalValue,
    renderSkills,
    x,
    y,
    npcID,
    [],
    [],
    npcID
      ? false
      : [
          r.baseValueAy[3],
          r.baseValueAy[23],
          T.item[r.equipments[9]]?.equip || 0,
          T.item[r.equipments[8]]?.equip || 0,
          itemID,
          r.baseValueAy[20],
          e.getAppearance(),
          e.getBodyType(),
          0,
          0,
          r.PlayerEquip[r.equipments[1]]?.[
            r.PlayerEquip[r.equipments[1]]?.[0] === 1 ? 2 : 4
          ] || 0,
        ],
    false,
  ];
}
function skills(e, g) {
  return require('../../client/systems/skill-order.js')(require('../original.cjs').originalRequire)(require("./group-status.cjs")
    .skills(g, e)
    .filter((id) => T.skill[id] && e.getSkill(id))
    .map((id) => ({
      id,
      cost: e.getSkill(id).mpCost,
      rl: e.getSkillCDLeft(id),
      s:
        e.getSkillCDLeft(id) > 0
          ? 3
          : !require('./group-actions.cjs').mpAvailable(e,id)
            ? 2
            : e.isUltimateSkillAvailable(id)
              ? 1
              : 4,
      enable: 0,
    })));
}
function panelAppearance(id, entity) {
  const r = role(id),
    equipped = (slot) => {
      const uid = r.equipments[slot],
        row = r.PlayerEquip[uid];
      return (
        r.inheritObj?.[uid]?.[0] || (row?.[0] === 2 ? row[1] : Number(uid)) || 0
      );
    },
    weapon = r.PlayerEquip[r.equipments[1]];
  return {
    bValue: entity.getBodyType(),
    fValue: entity.getAppearance(),
    sex: r.baseValueAy[3],
    school: r.baseValueAy[23],
    age: Number(entity.age?.finalValue) || r.baseValueAy[20],
    roleHeadValue: equipped(3),
    roleCoatId: equipped(2),
    roleEquipId: equipped(1),
    roleWig: equipped(8),
    roleFashion: equipped(9),
    weaponskinId: weapon?.[weapon[0] === 1 ? 2 : 4] || 0,
    makeInfo: r.titivateObj || {},
  };
}
function phase(g, formationId, roster) {
  const previous = g.enemies;
  g.formationId = formationId;
  g.stage = (g.stage || 0) + 1;
  g.enemies = {};
  g.units = {};
  g.animationBuffs = {};
  const f = B.fightarray[formationId];
  if(g.towerBattle&&!roster)roster=towerMultiplayer.formationRoster(g,f);
  for (const [i, id] of (roster ? [] : f.array_a).entries()) {
    if (!T.npc[id]) continue;
    const key =
      "npc" +
      id +
      (Object.values(g.enemies).some((n) => n.id === id) ? "#" + i : "");
    g.enemies[key] = {
      key,
      id,
      x: i % 4,
      y: Math.floor(i / 4),
      completionRequired: !(g.shengyuanHell && hell.rule.helpers.includes(id)) &&
        completionRequired(g.npcID, formationId, id),
      entity: rt.npc(id),
    };
  }
  if (roster)
    for (const n of roster)
      g.enemies[n.key] = { ...n, entity: n.entity || rt.npc(n.id) };
  if (!Object.keys(g.enemies).length)
    g.enemies["npc" + g.npcID] = {
      key: "npc" + g.npcID,
      id: g.npcID,
      x: 1,
      y: 1,
      entity: rt.npc(g.npcID),
    };
  g.mainKey =
    Object.values(g.enemies).find((n) => g.requiredNPCs?.includes(n.id))?.key ||
    (g.enemies["npc" + g.npcID] ? "npc" + g.npcID : Object.keys(g.enemies)[0]);
  // A summon rebuilds the original panel, including actors who never left.
  // Remember the new speakers separately from the current board.
  g.entrants=Object.keys(g.enemies).filter(key=>!roster||!previous?.[key]);
  g.entryRound=g.round;
  g.seenStage=new Set();
  g.battles = {};
  g.templates||={};
  const arena=[g.enemies[g.mainKey],...Object.values(g.enemies).filter(n=>n.key!==g.mainKey)];
  for (const id of Object.keys(g.players)) {
    g.players[id].itemCds ||= {};
    g.units[id] = {};
    for (const n of arena) {
      const bs = !g.templates[id]||!n.initialized||g.stage===1&&n.key===g.mainKey
        ? rt.pve(role(id), n.id, g.seed + Number(id) + n.id, {
            ...(g.towerBattle?towerState.battleData(role(id)):{}),
            fuben:g.copyType,
            multiple:!!(g.training||g.normalNPC||g.towerBattle),
            manualGroup:true,
            ...(g.towerBattle?{npcData:towerMultiplayer.enemyData(g,n.id)}:{}),
            ...(g.shengyuanHell ? {npcData:hell.npcData(n.id)} : {}),
          })
        : rt.pair(g.templates[id],g.players[id],n.entity),
        oldA = bs.entityA,
        oldB = bs.entityB;
      if (g.stage === 1 && n.key === g.mainKey) g.players[id] = oldA;
      g.templates[id]||=bs;
      if (!n.initialized) {
        n.entity = oldB;
        if (n.key.includes("#")) n.entity.battleID = n.key;
        require("./group-ai.cjs").install(n.entity, g);
        if(n.clone){n.entity._ais=(n.entity._ais||[]).filter(id=>!B.skill[B.ai[id]?.data2]?.summon);for(const part of String(B.skill[n.summonSkillID]?.SummonAttribute||'0').split('|')){const [attribute,value]=part.split(',').map(Number);if(n.entity.id2AttributeDic[attribute])n.entity.id2AttributeDic[attribute].addRawBonus(new (require('../original.cjs').originalRequire('RawBonus'))(value));}}
        n.initialized = true;
      }
      bs.entityA = g.players[id];
      bs.entityB = n.entity;
      // Original Ef205–208 store per-fighter line effects on the battle.
      // Every pair in this room must see the same entries across phases.
      bs.lineEfDatas = g.lineEfDatas ||= {};
      bs.actions = [];
      require("./group-phases.cjs").bind(bs, g);
      if (bs.attacker === oldA) bs.attacker = bs.entityA;
      else bs.attacker = n.entity;
      if (bs.defender === oldB) bs.defender = n.entity;
      else bs.defender = bs.entityA;
      g.units[id][n.key] = bs;
    }
    g.battles[id] = g.units[id][g.mainKey];
  }
  g.acted = new Set();
  g.turnOrder = null;
  g.transition = null;
  g.positions ||= Object.fromEntries(
    Object.keys(g.players).map((id, i) => [
      id,
      [
        [2, 3],
        [1, 3],
        [2, 2],
        [1, 2],
      ][i],
    ]),
  );
  g.partners ||= Object.fromEntries(
    Object.entries(g.players).map(([id, p]) => [
      id,
      require("./group-partners.cjs").create(p),
    ]),
  );
  for (const [id, companion] of Object.entries(g.partners)) {
    if (!companion) continue;
    companion.battles = {};
    for (const n of Object.values(g.enemies)) {
      // Construct a disposable pair, then bind the already initialized fighters.
      // Starting a shared boss again would duplicate passives and reset hit counts.
      const bs = rt.pair(g.templates[id],companion.entity,n.entity);
      if (!companion.initialized) {
        companion.entity.start(bs);
        companion.entity.startEffect(n.entity);
        companion.entity.startSpell();
        companion.initialized = true;
      }
      bs.entityA = companion.entity;
      bs.entityB = n.entity;
      bs.actions = [];
      require("./group-phases.cjs").bind(bs, g);
      companion.battles[n.key] = bs;
    }
  }
  for (const p of Object.values(g.players)) p.auto = 0;
  for (const n of Object.values(g.enemies)) n.entity.auto = 0;
  const initialBuffs = require("./group-status.cjs").buffs;
  for (const [id, p] of Object.entries(g.players))
    g.animationBuffs[id] = new Map(
      initialBuffs(p).map((s) => [s.id, s.ovrlp || 1]),
    );
  for (const n of Object.values(g.enemies))
    g.animationBuffs[n.key] = new Map(
      initialBuffs(n.entity).map((s) => [s.id, s.ovrlp || 1]),
    );
  for (const pairs of Object.values(g.units))
    for (const bs of Object.values(pairs))
      require("./group-status.cjs").bind(bs, g);
  for (const p of Object.values(g.partners))
    if (p)
      for (const bs of Object.values(p.battles))
        require("./group-status.cjs").bind(bs, g);
  const live=[...Object.values(g.players),...Object.values(g.enemies).map(n=>n.entity),...Object.values(g.partners).filter(Boolean).map(p=>p.entity)],listeners=new Set();
  for(const entity of live)for(const node=entity.statusEffects.begin();node.data;node.next())for(const value of Object.values(node.data))if(typeof value==='function')listeners.add(value);
  const buses=new Set([...live.map(e=>e.battleSystem?.eventBus),...Object.values(g.units).flatMap(v=>Object.values(v).map(bs=>bs.eventBus))].filter(Boolean));
  g.sharedEvents=new (require('../original.cjs').originalRequire('EventBus'))();
  for(const bus of buses)for(const [event,callbacks]of Object.entries(bus.dic))for(const callback of callbacks)if(listeners.has(callback)&&!g.sharedEvents.dic[event]?.includes(callback))g.sharedEvents.addListener(event,callback);
  for(const pairs of [...Object.values(g.units),...Object.values(g.partners).filter(Boolean).map(p=>p.battles)])for(const bs of Object.values(pairs))bs.eventBus=g.sharedEvents;
  for(const n of Object.values(g.enemies).filter(n=>n.creature&&!n.creatureStarted)){
    const target=n.friendly?g.enemies[g.mainKey].entity:g.players[Object.keys(g.players)[0]];
    const bs=rt.pair(g.templates[Object.keys(g.players)[0]],n.entity,target);
    require('./group-actions.cjs').prepare(bs,n.entity,target,g);
    if(!n.creatureBaseStarted)n.entity.start(bs);n.entity.startEffect(target);n.entity.startSpell();n.creatureStarted=true;
  }
}
const won = require("./group-victory.cjs");
function formation(g) {
  const objMap = { 1: { 1: {}, 2: {} }, 2: { 2: {}, 3: {} } },
    f = B.fightarray[g.formationId],
    own = f.type === 1 ? 1 : 2,
    positions = [
      [2, 3],
      [1, 3],
      [2, 2],
      [1, 2],
    ];
  let slot = 0;
  for (const [id, p] of Object.entries(g.players)) {
    const [x, y] = g.positions[id] || positions[slot++];
    objMap[own][own][id] = row(
      p,
      role(id),
      x,
      y,
      0,
      g.partners[id],
      !!g.copyType&&!g.training&&!g.towerBattle,
    );
    const companion = g.partners[id];
    if (companion) {
      const [partnerX,partnerY]=companion.position||[x,Math.max(0,y-1)];
      const data = row(
        companion.entity,
        null,
        partnerX,
        partnerY,
        companion.partnerId,
      );
      data[11] = !companion.active;
      objMap[own][own][companion.key] = data;
    }
  }
  for (const n of Object.values(g.enemies))
    // Original setup() reads only [1][1] and [2][2] for type 2/3 formations.
    // Friendly NPCs share the player's group; row[8] still selects NpcActor.
    objMap[n.friendly ? own : (f.type === 1 ? 2 : 1)][n.friendly ? own : (f.type === 1 ? 3 : 1)][n.key] = row(
      n.entity,
      null,
      n.x,
      n.y,
      n.id,
    );
  return objMap;
}
function recordsAfter(g,stage,after){
  return g.history.filter(h=>h.stage===stage&&h.seq>after).flatMap(h=>h.items);
}
function state(g, after = g.seq) {
  const speed = playback.state(g);
  const preparing=queue.waiting(g);
  const gameOver=g.abandoned||(!g.transition&&won(g))||!queue.participants(g).length;
  const n = g.enemies[g.mainKey].entity;
  const towerRun=g.towerBattle?store.withRole(g.towerOwner,()=>store.get().towerRun):null,
    reviveCount=Number(towerRun?.revives)||0,
    reviveCost=20*2**reviveCount,
    canRevive=!!g.towerBattle&&!g.abandoned&&!g.towerSettled&&!g.towerResult&&
      !won(g)&&!g.escaped.has(String(g.towerOwner))&&reviveCount<10;
  g.hp = Math.max(0, n.hp.remaining);
  g.maxHP = n.hp.limit;
  const estats = {},
    buffStates = {};
  for (const [id, p] of Object.entries(g.players))
    estats[id] = [...status(p), 0, 0, -1, [], []];
  for (const n of Object.values(g.enemies))
    estats[n.key] = [...status(n.entity), 0, 0, -1, [], []];
  for (const companion of Object.values(g.partners))
    if (companion)
      estats[companion.key] = [...status(companion.entity), 0, 0, -1, [], []];
  for (const [id, p] of Object.entries(g.players))
    buffStates[id] = require("./group-status.cjs").buffs(p);
  for (const n of Object.values(g.enemies))
    buffStates[n.key] = require("./group-status.cjs").buffs(n.entity);
  for (const p of Object.values(g.partners))
    if (p) buffStates[p.key] = require("./group-status.cjs").buffs(p.entity);
  const stats = Object.fromEntries(
    Object.entries(g.players).map(([id, p]) => [
      id,
      { hero: g.damage[id] || 0, receive: p.totalDmgReceived || 0 },
    ]),
  );
  return {
    seq: g.seq,
    round: g.round,
    stage: g.stage,
    formationId: g.formationId,
    displayNpcID: g.enemies[g.mainKey].id,
    hp: g.hp,
    maxHP: g.maxHP,
    pendingTransition: !!g.transition,
    preparing: !g.started,
    roundPreparing: preparing,
    readyActors: preparing?queue.readyActors(g):[],
    roundDeadline:preparing?g.roundDeadline||0:0,
    roundRemainingMs:preparing?(g.roundDeadline?Math.max(0,g.roundDeadline-Date.now()):queue.duration(g)):0,
    leaderID:g.leaderID,
    ...speed,
    readyPlayers: [...(g.readyPlayers||[])],
    playerCount: Object.keys(g.players).length-g.escaped.size,
    canAct: !g.started||gameOver||g.transition?[]:queue.participants(g).filter(
      id=>g.teamEncounter?preparing&&!g.pendingCommands[id]:id===require("./group-status.cjs").nextPlayer(g)),
    escaped: [...g.escaped],
    ...(g.towerBattle?{reviveCount,reviveCost,canRevive}:{}),
    gameOver,
    winID: won(g) ? 2 : 1,
    roleArr: Object.entries(g.players).map(([id, p]) => [
      Number(id),
      ...(g.restoredVitals?.[id] || [
        Math.max(1, p.hp.remaining),
        p.mp.remaining,
        p.hp.limit,
      ]),
    ]),
    arr: {
      dArr: recordsAfter(g,g.stage,after),
      // A threshold transformation can change the roster without the NPC
      // taking an action. Preserve its cue, without inventing a damage row.
      ...(g.transition?.sourceKey?{transitionCast:{actor:g.transition.sourceKey,
        skill:g.transition.skillID,round:g.round-1}}:{}),
      estats,
      sq: require("./group-status.cjs").order(g),
    },
    playerSkills: Object.fromEntries(
      Object.entries(g.players).map(([id, p]) => [
        id,
        {
          dataArr: skills(p, g),
          mpCost: p.getSkill(p.attackSkillEquipped)?.mpCost || 0,
          atkSkillID: p.attackSkillEquipped,
          isPartner: { [id]: g.partners[id]?.partnerId || 0 },
          summomState: { [id]: g.partners[id]?.active ? 1 : 0 },
          partnerLocked:queue.partnerLocked(g,g.partners[id]),
          emotion: p.emotion.remaining,
          uiEffIds: [],
        },
      ]),
    ),
    stats,
    buffStates,
  };
}
function persistVitals(g, onlyIfOver = false) {
  const {gameOver,canRevive} = state(g);
  const towerEntry=g.towerBattle&&!g.towerStaminaSpent;
  // A roster change can finish queued actions in the opening sequence.
  const saveActors=!onlyIfOver||gameOver||!!g.pendingMedicine;
  if (!saveActors && !towerEntry) return;
  const ended = gameOver && !canRevive;
  if(g.training){
    for(const [id,vitals]of Object.entries(g.initialVitals))if(ended||g.escaped.has(id))(g.restoredVitals||={})[id]=vitals;
    return;
  }
  const ids=Object.keys(g.players).filter(id=>!g.settledPlayers?.has(id)),restored={},settled=[];
  if(!ids.length)return;
  const hellVictory=ended && g.shengyuanHell && !g.transition && won(g) && hell.rule.bossIDs.includes(g.npcID);
  // Native actions already advanced in memory; keep failed persistence pending
  // so a retried request flushes the same result before acknowledging its seq.
  g.vitalsPending=true;
  store.updateMany(ids,roles=>{
    if(towerEntry&&!require('../tower/stamina.cjs').spend(roles[g.towerOwner].towerRun))
      throw Error('福地体力不足');
    if(g.pendingRevival)towerMultiplayer.payRevival(roles[g.towerOwner],g.pendingRevival);
    if(!saveActors)return;
    for(const id of ids){
        const player=g.players[id],r=roles[id],finished=ended||g.escaped.has(id);
        const medicine=g.pendingMedicine?.[id];
        if(medicine){
          const count=r.itemObj[medicine];
          if(!Number.isSafeInteger(count)||count<1)throw Error('背包中没有该药品');
          r.itemObj[medicine]=count-1;
        }
        const b = r.baseValueAy;
        if(finished && (hellVictory && !g.escaped.has(id) ? hell.restoreVictory(r) :
          require('../consumables.cjs').restoreAfterBattle(r,g.towerBattle))) {
          restored[id]=[b[27],b[29],b[28]];
        } else {
          b[27]=Math.max(1,player.hp.remaining);
          b[28]=player.hp.limit;
          b[29]=player.mp.remaining;
        }
        if(finished)settled.push(id);
    }
  });
  if(towerEntry)g.towerStaminaSpent=true;
  if(g.pendingRevival){g.lastRevival=g.pendingRevival;delete g.pendingRevival;}
  Object.assign(g.restoredVitals||={},restored);g.settledPlayers||=new Set();
  for(const id of settled)g.settledPlayers.add(id);
  delete g.pendingMedicine;
  delete g.vitalsPending;
}
function towerTemporaryItem(g,player,p){
  const itemID=Number(p.itemID),item=T.item[itemID],temporary=towerState.B.lh_temporary[itemID],run=store.get().towerRun;
  if(!temporary||!(run?.items?.[itemID]>0))return null;
  if(!item||item.Type!==2||player.getItemCD(itemID)>0)return '本场无法使用该临时塔物品';
  const allowed=[2,3,6,23,24,25,33],formation=B.fightarray[g.formationId];
  if(!allowed.includes(item.Effect)||(item.fightlimit?.length&&!item.fightlimit.includes(g.formationId))||(formation?.item?.length&&!formation.item.includes(itemID)))return '本场战斗无法使用该物品';
  if(p.targetID&&!g.players[p.targetID])return '请选择我方角色';
  return {itemID,item};
}
function useTowerTemporaryItem(g,bs,player,p,temporary){
  const {itemID,item}=temporary,recipient=g.players[p.targetID]||player,commands=require('./group-actions.cjs');
  if(recipient===player||[24,33].includes(item.Effect))bs.usePotion(player.battleID,itemID);
  else{
    switch(item.Effect){
      case 2:recipient.heal(item.Data1,true);break;
      case 3:recipient.recoverMp(item.Data1,true);break;
      case 6:recipient.hp.limit=Math.min(recipient.hp.finalValue,recipient.hp.limit+item.Data1);break;
      case 23:recipient.hp.init();recipient.mp.init();break;
      case 25:recipient.heal(item.Data1,true);recipient.recoverMp(item.Data2,true);break;
    }
    player.add2ItemCD(itemID);commands.pass(bs);
  }
  store.update(r=>{r.towerRun.items[itemID]--;});
  return {medicine:[String(player.battleID),String(recipient.battleID),itemID,recipient.hp.remaining,recipient.hp.limit,recipient.mp.remaining]};
}
// The first client to finish its animation can advance the room while a
// slower client is still fetching the preceding attack. Keep the final board
// for that client. Reuse the bounded history rather than duplicating records.
function archiveStage(g){
  if(Object.keys(g.players).length<2)return;
  const stages=g.completedStages??=new Map();
  stages.set(g.stage,{end:state(g),objMap:g.openingScene?.objMap,entrants:g.entrants});
  if(stages.size>4)stages.delete(stages.keys().next().value);
}
function archivedState(g,previous,after){
  const {end}=previous;
  return {...end,arr:{...end.arr,dArr:recordsAfter(g,end.stage,after)}};
}
function packet(g, team, fromStage) {
  playback.followLeader(g,team);
  const previous=fromStage>=1&&g.completedStages?.get(fromStage+1);
  const unseen=!g.seenStage.has(String(store.roleID()));
  const advancing=fromStage+1===g.stage;
  const opening=unseen&&g.openingScene&&(advancing||g.openingScene.seq===g.seq||
    g.roundStartSeq===g.openingScene.seq)?g.openingScene:null;
  const battleData=previous?archivedState(g,previous,0):state(g,opening?opening.seq-1:g.seq);
  if(previous)battleData.arr.entrants=previous.entrants;
  else if(!g.normalNPC&&!g.training&&g.started&&unseen&&
      (g.round===g.entryRound||opening))battleData.arr.entrants=g.entrants;
  return {
    eRet: 1,
    localGroup: true,
    localGroupBattleID: g.id,
    npcID: g.npcID,
    roomID: team.id,
    actionSeq:g.actions[store.roleID()]||0,
    training:!!g.training,
    normalNPC:!!g.normalNPC,
    ...(g.towerBattle?{towerBattle:true,towerFloor:g.towerFloor,...towerMultiplayer.stamina(g.towerOwner)}:{}),
    formationId: battleData.formationId,
    objMap: previous?.objMap||opening?.objMap||formation(g),
    battleData,
  };
}
function adaptRecords(g, b, n, actionRound) {
  b.groupAccountedDamage ||= {};
  for (const [actor, stat] of Object.entries(b.stats)) {
    const owner = actor.split("#")[0],
      old = b.groupAccountedDamage[actor] || 0;
    if (g.players[owner])
      g.damage[owner] = (g.damage[owner] || 0) + Math.max(0, stat.hero - old);
    b.groupAccountedDamage[actor] = stat.hero;
  }
  return require("./group-records.cjs")(
    {
      ...g,
      recordNpcID: n.id,
      recordNpcKey: n.key,
      actionRound,
      animationBuffs: g.animationBuffs,
    },
    b.actions.splice(0),
  );
}

// The board under an opening animation must describe the actors before that
// animation. A later join uses the live board and starts at its current cursor.
function recordOpening(g, advanceSequence) {
  const objMap=formation(g),items=[];
  require('./group-round.cjs')(g,require('./group-actions.cjs'),(bs,n)=>adaptRecords(g,bs,n,g.round),items);
  if(g.shengyuanHell)retireSummons(g,items);
  if(items.length||advanceSequence)g.seq++;
  g.openingScene=items.length||Object.keys(g.players).length>1?{seq:g.seq,objMap}:null;
  if(items.length){
    g.history.push({seq:g.seq,stage:g.stage,items});
    if(g.history.length>100)g.history.shift();
  }
}

function finishVictory(team,g) {
  const id=g.npcID;
  if (!g.training && !g.normalNPC && won(g) && !g.transition && !team.killed.includes(id)) {
    team.killed.push(id);
    require("../shadow-valley.cjs").finish(team,id,teams.broadcast);
    require("../tianji-locks.cjs").finish(team, id, teams.broadcast);
    teams.broadcast(team, "TeamCopyProgressUpdate", { killedNpc: team.killed });
    // Boss-linked doors must also open when rewards are deferred locally.
    // In the original flow this notification follows boss settlement.
    const gear = B.gear[B.elite_npc[id]?.gear_id];
    if (gear && ([4, 5].includes(gear.type) || (g.shengyuanHell && gear.type===9)) && gear.parameter?.includes(id)) {
      team.gears ||= [];
      if (!team.gears.includes(gear.id)) {
        team.gears.push(gear.id);
        teams.broadcast(team, "OpenGearNotify", {
          gearId: gear.id,
          roleId: 0,
        });
      }
    }
  }
}

function startWhenReady(g) {
  if(g.started||g.abandoned||Object.keys(g.players).some(id=>!g.escaped.has(id)&&!g.readyPlayers.has(id)))return;
  g.started=true;
  g.seq++;
  queue.reset(g);
}

function retireSummons(g,items) {
  const retired=require('./group-summons.cjs')(g);
  if(retired.length)items.push([7,{r:g.round-1,scene:[],dotInfos:[],eventInfos:[]},[],retired]);
}
function runSharedRound(team,g) {
  if(g.roundReleased)queue.stop(g);
  const commands=require('./group-actions.cjs');
  const items=[];
  require('../original.cjs').originalRequire('Flags').recordEnabled=true;
  require('./group-round.cjs')(g,commands,(bs,n)=>adaptRecords(g,bs,n,g.round),items);
  retireSummons(g,items);
  g.history.push({seq:g.seq,stage:g.stage,items});if(g.history.length>100)g.history.shift();
  persistVitals(g);
  finishVictory(team,g);
}

function expireRound(team,g) {
  if(!queue.releaseExpired(g))return false;
  g.seq++;
  runSharedRound(team,g);
  return true;
}

function startClock(team,g) {
  queue.start(g,()=>store.withGlobal(()=>{
    try{
      // Timers can outlive a reset, team replacement, or administrative edit.
      const owner=g.soloOwner||team.leader;
      if(!team.entered||teams.teamOf(owner)!==team||
          groupRooms.get(team,owner,g.npcID)!==g||!groupRooms.valid(g))return;
      if(g.vitalsPending)persistVitals(g);
      expireRound(team,g);
    }catch(error){
      // A failed post-round commit is retried by the next bound request.
      console.error('多人回合超时处理失败',error);
    }
  }));
}

// Only explicit departure releases a turn. A disconnected role may reconnect.
function leaveBattle(team,roleID,g=team.groupBattle) {
  const id=String(roleID);
  if(!g?.players?.[id]||!groupRooms.valid(g))return;
  if(g.vitalsPending){persistVitals(g);finishVictory(team,g);}
  if(g.escaped.has(id)||!groupRooms.active(g))return;
  g.escaped.add(id);
  g.readyPlayers.delete(id);
  delete g.pendingCommands[id];
  require('./group-status.cjs').depart(g.players[id]);
  require('./group-status.cjs').depart(g.partners[id]?.entity);
  g.seq++;
  const remaining=queue.participants(g);
  g.abandoned=!remaining.length;
  if(g.abandoned)queue.stop(g);
  if(!g.started){
    // Never write a stale snapshot for a player who left before the opening.
    (g.settledPlayers||=new Set()).add(id);
    startWhenReady(g);
  }else if(g.abandoned){
    persistVitals(g);
  }else{
    g.roundReleased=remaining.every(key=>g.pendingCommands[key]);
    runSharedRound(team,g);
  }
}

function rpc(method,p={}) {
  const result=dispatch(method,p);
  return result&&typeof p.localGroupBattleID==='string'?{...result,localGroupBattleID:p.localGroupBattleID}:result;
}
function dispatch(method, p) {
  if(method==='localGroupPreparation'){
    // The original protobuf has no remaining-time field. A reconnect must
    // display the same deadline as the party without extending the invite.
    const team=teams.teamOf(store.roleID());
    return {eRet:1,remainingMs:team?.bossPending&&team.bossPending===Number(p.npcID)
      ?Math.max(0,team.bossDeadline-Date.now()):0};
  }
  if(method==='enterTowerGroupBattle'){
    const room=towerMultiplayer.open(store.roleID(),p);
    if(!room||Object.hasOwn(room,'eRet'))return room||fail('无法发起塔楼多人战斗');
    try{
      const result=rpc('localGroupBegin',{npcID:room.npcID,roomID:room.id});
      if(result?.eRet===1)return result;
      towerMultiplayer.close(store.roleID());
      return result||fail('塔楼战斗初始化失败');
    }catch(error){
      if(!room.soloBattles[store.roleID()]?.towerStaminaSpent)towerMultiplayer.close(store.roleID());
      throw error;
    }
  }
  if(method==='localTowerGroupResult'||method==='reviveMulti'){
    const room=p.roomID!=null||p.npcID!=null?towerMultiplayer.resolve(store.roleID(),p.npcID,p.roomID):towerMultiplayer.current(store.roleID());
    const g=room?.soloBattles?.[String(store.roleID())];
    if(!g)return method==='reviveMulti'?{eRet:3}:fail('塔楼战斗已失效');
    if(!accepts(g,p))return changedRole();
    if(g.vitalsPending)persistVitals(g);
    return method==='reviveMulti'?towerMultiplayer.revive(g,p,state,persistVitals):towerMultiplayer.settle(g,state(g));
  }
  if(method==='enterMulitiNpcBattle'){
    const room=normalNPC.open(store.roleID(),p.npcID);
    if(!room)return fail('无法发起该NPC战斗');
    p={...p,roomID:room.id};
    method='localGroupBegin';
  }
  if(method==='beginMultiPVEBattle'||method==='mulitiNpcBattleResult'){
    const room=normalNPC.current(store.roleID()),g=room?.soloBattles?.[store.roleID()];
    if(!g)return fail('NPC战斗尚未开始');
    if(!accepts(g,p))return changedRole();
    if(method==='mulitiNpcBattleResult'){
      if(state(g).gameOver&&!won(g))return {eRet:1,win:false,rewardArray:{},equipObj:{}};
      return rpc('localGroupReward',{npcID:g.npcID,roomID:room.id,localGroupBattleID:g.id});
    }
    const action={0:5,1:1,2:2,3:3,6:1,7:7,8:8,10:10,22:22}[Number(p.action)];
    return rpc('localGroupAction',{npcID:g.npcID,roomID:room.id,localGroupBattleID:g.id,seq:p.seq||((g.actions[store.roleID()]||0)+1),after:p.after,action,itemID:p.action===2?p.paramID:0,position:p.action===10?p.battleID:'',useMp:p.action===1?p.paramID:0,targetID:p.battleID,skillID:p.action===6?p.paramID:0});
  }
  if(training && method===training.rules.closeMethod){
    const g=training.team(store.roleID())?.soloBattles?.[store.roleID()];
    if(!g||!accepts(g,p))return changedRole();
    training.close(store.roleID());return {eRet:1};
  }
  if(method==='getTeamSkill'||method==='getTeamFighterInfo'){
    const team=training?.resolve(store.roleID(),p.npcID,p.roomID)||normalNPC.resolve(store.roleID(),p.npcID,p.roomID)||towerMultiplayer.resolve(store.roleID(),p.npcID,p.roomID)||teams.teamOf(store.roleID()),g=require('./group-rooms.cjs').get(team,store.roleID());
    if(!g||Number(p.roomID)!==Number(team.id))return fail('战场已失效');
    if(!accepts(g,p))return changedRole();
    if(method==='getTeamFighterInfo')return rpc('localGroupFighterInfo',{...p,npcID:g.npcID});
    if(p.battleID&&String(p.battleID)!==String(store.roleID()))return fail('只能查询本角色的绝招');
    const data=rpc('localGroupSkills',{npcID:g.npcID,roomID:team.id,localGroupBattleID:g.id});
    return data.eRet===1?{...data,stage:g.stage,round:g.round,localGroupSelection:p.localGroupSelection,
      dataArr:[...data.dataArr,data.attackMpCost]}:data;
  }
  if (
    ![
      "localGroupBegin",
      "localGroupReady",
      "localGroupSpeed",
      "localGroupState",
      "localGroupAction",
      "localGroupSkills",
      "localGroupFighterInfo",
      "localGroupReward",
      "localGroupAdvance",
    ].includes(method)
  )
    return null;
  const id = Number(p.npcID),
    team = training?.resolve(store.roleID(),id,p.roomID,method==='localGroupBegin')||normalNPC.resolve(store.roleID(),id,p.roomID)||towerMultiplayer.resolve(store.roleID(),id,p.roomID)||teams.teamOf(store.roleID()),
    elite = team?.training ? training.rules.elite : team?.normalNPC ? {alone:1} : B.elite_npc[id];
  if (!team?.entered || !elite || (!team.training && !T.npc[id]))
    return fail("请先进入该团本并组队");
  if (elite.fuben && Number(elite.fuben) !== Number(team.copyType))
    return fail("首领不属于当前副本");
  if (method === "localGroupBegin") {
    if(team.bossPending)return fail("请先完成首领挑战准备");
    if (hell.naval(elite)) return fail('海战已取消，请从圣渊海岸开始挑战');
    // Mirror CopyFightModel.checkAppearCondition for the three gear-gated
    // opponents. Replaying a direct start cannot bypass the scene puzzle.
    if (elite.appearcondition?.startsWith("0|1,") &&
        !elite.appearcondition.slice(4).split(",").every(key=>team.gears?.includes(Number(key))))
      return fail("请先完成场景机关");
    const rooms=require('./group-rooms.cjs'),solo=!!elite.alone;
    const participants=solo?[store.roleID()]:[...team.members];
    if(!team.normalNPC&&participants.some(id=>normalNPC.activeBattle(id)))return fail('有队员正在挑战普通NPC，请等待战斗结束');
    let current=rooms.get(team,store.roleID(),id);
    if(p.localGroupBattleID!=null&&(!current||!accepts(current,p)||current.npcID!==id||
        !current.started||!rooms.active(current)))return fail('首领战斗已变更');
    if(current&&rooms.valid(current)&&current.vitalsPending){persistVitals(current);finishVictory(team,current);}
    if(team.towerBattle&&towerMultiplayer.active(team))return packet(current,team);
    if (
      !current || current.npcID !== id || current.abandoned ||
      (state(current).gameOver && !won(current))
    ) {
      if (current && !current.abandoned && !state(current).gameOver)
        return fail("请先结束当前群战");
      if(solo&&rooms.active(team.groupBattle))return fail('请先结束首领战斗');
      if(!solo&&elite.need_leader&&Number(team.leader)!==Number(store.roleID()))return fail('请由队长发起首领战斗');
      if(Object.entries(team.soloBattles||{}).some(([owner,battle])=>rooms.active(battle)&&(!solo||Number(owner)!==Number(store.roleID())&&battle.npcID===id)))return fail('队员正在挑战该目标，请等待战斗结束');
      if (team.shengyuanHell) {
        const error = hell.challengeError(team, id, teams.activeMap(role(store.roleID()), team));
        if (error) return fail(error);
        if (participants.some(memberID => !hell.qualified(role(memberID))))
          return fail("圣渊地狱要求所有参战者综合达到神乎其技1重");
      }
      const g = current = {
        id: crypto.randomUUID(),
        npcID: id,
        // elite.alone selects a private room, not a different turn order.
        // All dungeon encounters collect choices before the first actor moves.
        teamEncounter:!team.training&&!team.normalNPC&&!team.towerBattle,
        training:!!team.training,
        normalNPC:!!team.normalNPC,
        towerBattle:!!team.towerBattle,
        towerOwner:team.towerBattle?store.roleID():0,
        towerFloor:team.towerBattle?team.floor:0,
        towerLevel:team.towerBattle?team.level:0,
        towerEventFight:!!team.eventFight,
        initialVitals:team.training?{[store.roleID()]:[role(store.roleID()).baseValueAy[27],role(store.roleID()).baseValueAy[29],role(store.roleID()).baseValueAy[28]]}:null,
        soloOwner:solo?store.roleID():0,
        copyType: team.copyType,
        shengyuanHell: !!team.shengyuanHell,
        key: team.id + ":" + team.epoch + ":group:" + id+(solo?':'+store.roleID():''),
        players: Object.fromEntries(
          participants.map((id) => [id, rt.player(role(id), { fuben: team.copyType,multiple:!!(team.training||team.normalNPC) })]),
        ),
        seed: crypto.randomInt(1, 0x7fffffff),
        seq: 0,
        round: 1,
        actions: {},
        damage: {},
        history: [],
        escaped: new Set(),
        readyPlayers: new Set(),
        started: participants.length === 1,
        leaderID:solo?store.roleID():team.leader,
        pendingCommands:{},
        roleRevisions:roomIdentity.capture(participants),
      };
      if(solo){team.soloBattles||={};team.soloBattles[store.roleID()]=g;}
      else team.groupBattle=g;
      // Choose once per room. State reads and reconnects reuse the same board.
      // Trials use the standard single-enemy fallback, never a global NPC row.
      const formations=g.training ? [] : T.npc[id].fightarray.filter(x=>B.fightarray[x]);
      const formationID=formations[g.shengyuanHell && id===13022 ? g.seed % formations.length : 0];
      phase(g, formationID||1028,formationID?null:[{key:"npc"+id,id,x:1,y:2,completionRequired:true}]);
      const creatures=require('./group-creatures.cjs').initial(g);
      if(creatures.length){
        phase(g,g.formationId,[...Object.values(g.enemies),...creatures]);
        g.entrants=Object.keys(g.enemies);
      }
      if(g.started){
        require('../original.cjs').originalRequire('Flags').recordEnabled=true;
        queue.reset(g);
        recordOpening(g,false);
        persistVitals(g,true);
      }
    }
    if (!current.players[store.roleID()])
      return fail("战斗开始后无法中途参战");
    if (current.escaped.has(String(store.roleID())))
      return fail("已退出本场战斗，请等待队友结束后再进入");
    return packet(current, team);
  }
  const g = require('./group-rooms.cjs').get(team,store.roleID(),id);
  if (!g || g.npcID !== id) return fail("群战尚未开始");
  if(!accepts(g,p))return changedRole();
  const player = g.players[store.roleID()];
  if (!player) return fail("未参加本场群战");
  if(g.vitalsPending){persistVitals(g);finishVictory(team,g);}
  playback.followLeader(g,team);
  // A request can win the event-loop race with a timer at the deadline.
  const elapsed=expireRound(team,g);
  if(method==='localGroupSpeed'){
    if(!groupRooms.active(g)||g.escaped.has(String(store.roleID())))return fail('当前战斗已结束或已退出');
    const error=playback.select(g,p.speed);
    if(error)return fail(error);
    return {eRet:1,battleData:state(g,Number(p.after)||0)};
  }
  if(method==="localGroupReady"){
    if(team.bossPending)return fail("请先完成首领挑战准备");
    if(g.escaped.has(String(store.roleID())))return fail("已退出本场战斗");
    if(g.readyPlayers.has(String(store.roleID())))return {eRet:1,battleData:state(g,Number(p.after)||0)};
    g.readyPlayers.add(String(store.roleID()));
    g.seq++;
    startWhenReady(g);
    return {eRet:1,battleData:state(g,Number(p.after)||0)};
  }
  if (method === "localGroupFighterInfo") {
    const entity =
      g.players[String(p.battleID)] ||
      g.enemies[String(p.battleID)]?.entity ||
      Object.values(g.partners).find(
        (companion) => companion?.key === String(p.battleID),
      )?.entity;
    if (!entity) return fail("角色不在当前战场");
    const inspected = require("./group-status.cjs").inspectionBuffs(entity);
    const details = inspected
      .filter(s => s.localDescription || s.localDescriptionSuffix || Number.isFinite(s.localValue))
      .map(({ id, localDescription, localDescriptionSuffix, localValue }) => [id, { localDescription, localDescriptionSuffix, localValue }]);
    return {
      eRet: 1,
      battleID: String(p.battleID),
      ...(g.players[String(p.battleID)]
        ? { panelAppearance: panelAppearance(String(p.battleID), entity) }
        : {}),
      hp: entity.hp.remaining,
      hplmt: entity.hp.limit,
      maxhp: entity.hp.finalValue,
      mp: entity.mp.remaining,
      maxmp: entity.mp.finalValue,
      info: {
        se: inspected.map((s) => [s.id, s.ovrlp || 1, s.rl, s.dmgHp234x || 0]),
        emo: entity.emotion.remaining,
        ...(details.length ? { localStateDetails: Object.fromEntries(details) } : {}),
      },
    };
  }
  if (method === "localGroupState"){
    if(p.stage!=null&&Number(p.stage)!==g.stage){
      const previous=g.completedStages?.get(Number(p.stage));
      if(previous)return {eRet:1,battleData:archivedState(g,previous,Number(p.after)||0)};
      const scene=packet(g,team);
      return {eRet:1,battleData:scene.battleData,scene};
    }
    if(p.playedRound===g.round&&p.stage===g.stage&&Number.isSafeInteger(p.after)&&p.after>=g.roundStartSeq&&
        p.after<=g.seq&&!g.escaped.has(String(store.roleID()))){
      g.seenStage.add(String(store.roleID()));
      if(!player.isDead&&player.hp.remaining>0)startClock(team,g);
    }
    return {
      eRet: 1,
      battleData: state(g, Number(p.after) || 0),
      ...(Number(p.stage) !== g.stage ? { scene: packet(g, team) } : {}),
    };
  }
  if (method === "localGroupAdvance") {
    if (!g.started) return fail("请等待全员准备");
    if(p.stage!=null&&p.stage!==g.stage)return packet(g,team,p.stage);
    require("../original.cjs").originalRequire("Flags").recordEnabled=true;
    if (g.transition) {
      archiveStage(g);
      const sameArena=!!g.transition.roster,acted=g.acted,turnOrder=g.turnOrder,pending=g.pendingCommands,released=g.roundReleased;
      g.requiredNPCs = g.transition.requiredNPCs;
      if(!sameArena)require('./group-phases.cjs').resetCooldowns(g);
      phase(g, g.transition.formationId, g.transition.roster);
      if(sameArena){g.acted=acted;g.turnOrder=turnOrder;g.pendingCommands=pending;g.roundReleased=released;}
      else queue.reset(g);
      recordOpening(g,true);
      if(queue.waiting(g))g.roundStartSeq=g.seq;
      persistVitals(g,true);
      // Queued attacks can defeat a transformed boss during the opening.
      // In that case there is no subsequent action to unlock the next map.
      finishVictory(team,g);
    }
    return packet(g, team,p.stage);
  }
  if (method === "localGroupSkills")
    return {
      eRet: 1,
      dataArr: skills(player, g),
      attackMpCost: player.getSkill(player.attackSkillEquipped)?.mpCost || 0,
      atkSkillID: player.attackSkillEquipped,
    };
  if (method === "localGroupReward") {
    if(g.towerBattle)return fail('请通过福地守关结算领取奖励');
    if (g.escaped.has(String(store.roleID())) || g.transition || !won(g))
      return fail("首领尚未击败");
    if(g.training)return {eRet:1,rewardArray:{},equipObj:{},stats:state(g).stats,round:g.round};
    if(g.normalNPC){
      if(g.rewarded)return {eRet:1,already:true,rewardArray:{},equipObj:{}};
      let rewards;
      store.update(r=>{
        // The same ordinary opponent can require an original formation.
        // Commit its win with its drops, before acknowledging the result.
        require('../instances.cjs').record(r,id);
        require('../ordinary-tasks.cjs').recordWin(r,id);
        require('../achievements.cjs').recordNpcWin(r,id);
        rewards=require('../game.cjs').npcReward(r,id,false);
      });
      g.rewarded=true;return {eRet:1,win:true,...rewards};
    }
    const r = store.get();
    if (r.dungeonAwards?.includes(g.key))
      return { eRet: 1, rewardArray: {}, equipObj: {}, already: true };
    let rewards;
    store.update((r) => {
      r.dungeonAwards ||= [];
      r.dungeonAwards.push(g.key);
      rewards = require("../game.cjs").npcReward(r, id, true);
      r.copyBattleStats = { npcID: id, round: g.round, stats: state(g).stats };
    });
    return { eRet: 1, ...rewards, stats: state(g).stats, round: g.round };
  }
  if(!g.started)return fail("请等待全员准备");
  const seq = Number(p.seq),
    action = Number(p.action),
    skillID = Number(p.skillID) || player.attackSkillEquipped;
  if (!Number.isSafeInteger(seq) || seq < 1) return fail("行动序号无效");
  if(p.stage!=null&&p.stage!==g.stage)return fail("本阶段已结束，请等待战报");
  if (seq <= (g.actions[store.roleID()] || 0))
    return { eRet: 1, battleData: state(g,p.after??g.seq) };
  const staleCursor=p.after==null?g.round>1||g.stage>1:
    !Number.isSafeInteger(p.after)||p.after<g.roundStartSeq||p.after>g.seq;
  if(elapsed||(p.round!=null&&p.round!==g.round)||(g.teamEncounter&&staleCursor))
    return fail("本回合已结束，请等待战报");
  if (
    state(g).gameOver ||
    player.isDead || player.hp.remaining<=0 ||
    g.escaped.has(String(store.roleID())) ||
    g.transition
  )
    return fail("当前角色无法继续行动");

  const commands = require("./group-actions.cjs"),temporary=action===2&&g.towerBattle?towerTemporaryItem(g,player,p):null;
  const temporaryTowerItem=action===2&&g.towerBattle&&towerState.B.lh_temporary[Number(p.itemID)];
  const invalid = temporaryTowerItem
    ? typeof temporary==='string'?temporary:temporary?'':'本场无法使用该临时塔物品'
    : commands.validate(g, player, p, action, skillID);
  if (invalid) return fail(invalid);
  if (action === 8) {
    g.seenStage.add(String(store.roleID()));
    startClock(team,g);
    return { eRet: 1, battleData: state(g) };
  }
  if(action!==5&&g.pendingCommands[store.roleID()])return fail('已准备，请等待本回合');
  g.seenStage.add(String(store.roleID()));
  if(action===22){
    const companion=g.partners[store.roleID()];
    if(queue.partnerLocked(g,companion))return fail('本回合无法再次切换伙伴');
    companion.switchedAt=g.roundStartSeq;
    if(!companion.active)companion.position=require('./group-positions.cjs').partner(g,store.roleID());
    const position=companion.position;
    companion.active=!companion.active;
    if(!companion.active)require('./group-status.cjs').depart(companion.entity);
    g.actions[store.roleID()]=seq;g.seq++;
    const meta={r:g.round-1,scene:[],dotInfos:[],eventInfos:[]};
    g.history.push({seq:g.seq,stage:g.stage,items:[[11,meta,[],companion.key,[[0,...position],companion.active?1:0]]]});
    if(g.history.length>100)g.history.shift();
    if(companion.active&&g.turnOrder&&!g.turnOrder.includes(companion.key))g.turnOrder=require('./group-status.cjs').order(g);
    startClock(team,g);
    return {eRet:1,battleData:state(g,Number(p.after)||0)};
  }
  if(g.teamEncounter&&action!==5){
    if(!queue.enqueue(g,String(store.roleID()),{...p,skillID}))return fail('已准备，请等待本回合');
    g.actions[store.roleID()]=seq;g.seq++;
    if(g.roundReleased)runSharedRound(team,g);
    else startClock(team,g);
    return {eRet:1,battleData:state(g,Number(p.after)||0)};
  }
  if (action === 5) {
    g.actions[store.roleID()] = seq;
    leaveBattle(team,store.roleID(),g);
    return { eRet: 1, battleData: state(g, Number(p.after) || 0) };
  }
  if (g.acted.has(String(store.roleID())))
    return fail("已完成本回合行动，请等待队友");
  if (require("./group-status.cjs").nextPlayer(g) !== String(store.roleID()))
    return fail("尚未轮到当前角色出手");
  const target=queue.targetFor(g,p.targetID,false);
  if (!target || target.entity.isDead) return fail("目标已被击败");
  const bs = g.units[store.roleID()][target.key],
    npc = target.entity;
  require("../original.cjs").originalRequire("Flags").recordEnabled = true;
  commands.prepare(bs, player, npc, g);
  const actionRound = g.round;
  const extra = temporary?useTowerTemporaryItem(g,bs,player,p,temporary):commands.act(g, bs, player, p, action, skillID);
  require("./group-status.cjs").notifyDeaths(g);
  g.actions[store.roleID()] = seq;
  g.seq++;
  g.acted.add(String(store.roleID()));
  const adapt = (b, n) => adaptRecords(g, b, n, g.round);
  const items = adapt(bs, target),
    meta = { r: actionRound - 1, scene: [], dotInfos: [], eventInfos: [] };
  require("./group-phases.cjs").check(g);
  const retired = require("./group-summons.cjs")(g);
  if (retired.length) items.push([7, meta, [], retired]);
  if (extra?.move)
    items.unshift([10, meta, [], String(player.battleID), [extra.move], []]);
  if (extra?.medicine) {
    const [actor, recipient, item, hp, limit, mp] = extra.medicine;
    items.unshift([3, meta, [], actor, recipient, item, hp, limit, [], mp]);
  }
  require("./group-phases.cjs").check(g);
  require("./group-round.cjs")(g, commands, adapt, items);
  require("./group-phases.cjs").check(g);
  const retiredAfterRound = require("./group-summons.cjs")(g);
  if (retiredAfterRound.length) items.push([7, meta, [], retiredAfterRound]);
  g.history.push({ seq: g.seq, stage: g.stage, items });
  if (g.history.length > 100) g.history.shift();

  persistVitals(g);
  finishVictory(team,g);
  return { eRet: 1, battleData: state(g, Number(p.after) || 0) };
}
module.exports = { leaveBattle, rpc:(...args)=>store.withGlobal(()=>rpc(...args)) };
