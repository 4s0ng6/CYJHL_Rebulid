const {highestSkillLevel}=require('./martial-evaluation.cjs');
const store = require("./store.cjs"),
  sys = require("./config/systems.json"),
  T = require("./config/tables.json");
const teams = new Map();
const { protocols } = require('./original.cjs');
const groupDeadline = require('./battle/group-deadline.cjs');
const hell = require('./shengyuan-hell.cjs');
let serial = 100;
let peers = new Set();
const lobbyMaps=new Set(Object.values(sys.copyconstant).map(c=>Number(c.id)));
function teamOf(role) {
  return [...teams.values()].find((t) => t.members.has(Number(role)));
}
function role(id) {
  return store.withRole(id, () => store.get());
}
function member(id, t, shared = true) {
  const r = role(id),
    b = r.baseValueAy,
    entity = require("./battle-runtime.cjs").player(r),
    equipped = (slot) => {
      const uid = r.equipments[slot],
        row = r.PlayerEquip[uid];
      return (
        r.inheritObj?.[uid]?.[0] || (row?.[0] === 2 ? row[1] : Number(uid)) || 0
      );
    },
    weapon = r.PlayerEquip[r.equipments[1]];
  return {
    RoleId: r.roleID,
    RoleName: shared ? require('./realms.cjs').roleLabel(r) : b[1],
    Ready: t?.ready.has(Number(id)) ? 1 : 0,
    Online: [...peers].some((p) => p.roleID === Number(id)) ? 1 : 0,
    MemberExtendData: {
      roleSex: b[3],
      roleHead: T.item[equipped(8)]?.equip || 0,
      roleBody: T.item[equipped(9)]?.equip || 0,
      roleWeapon: equipped(1),
      roleTitle: r.equipTitle || 0,
      WeaponSkinId: weapon?.[weapon[0] === 1 ? 2 : 4] || 0,
      MakeUpID: r.titivateObj?.[5] || 0,
      roleSchool: b[23],
      roleSkillLevel: highestSkillLevel(r),
      roleAge: entity.getDisplayAge(),
      baseGengu: entity.baseGengu,
      numDeaths: b[41],
      appearBase: b[21],
      TotalGameTime: b[36],
      NumStuffed: Math.ceil(entity.numStuffed) + 10000,
      YoungTimes: require('./age-consumables.cjs').value(r),
      TeamCopyPrivateProgress: 0,
    },
  };
}
function brief(t) {
  return {
    TeamId: t.id,
    TeamLeaderId: t.leader,
    TeamLeaderName: require('./realms.cjs').roleLabel(role(t.leader)),
    TeamLength: t.members.size,
    TeamCapacity: 4,
    TeamProgress: t.copyType===hell.rule.copyType ? hell.rule.progress(t.killed) : t.killed.length,
    TeamDeclaration: t.declaration,
  };
}
function application(id) {
  const applicant = role(id);
  return {
    ApplyRoleId:id, ApplyRoleName:require('./realms.cjs').roleLabel(applicant),
    ApplyTime:Date.now(), ApplyAnswer:0, RoleSchool:applicant.baseValueAy[23],
    RoleSkillLevel:highestSkillLevel(applicant),
  };
}
function info(t) {
  return {
    TeamBrief: brief(t),
    TeamMemberList: [...t.members].map((id) => member(id, t)),
    ApplyInfoList: [...t.applicants].map(application),
    RoleSlot: [...t.members].map((id, i) => ({ RoleId: id, RoleSlot: i + 1 })),
    KilledNpc: t.killed,
    OpenedGear: t.gears,
    TeamTianJiLockData: {
      currentGearId: t.tianjiOperator ? t.tianjiCurrentGear : 0,
      operatorId: t.tianjiOperator || 0,
      operatorName: t.tianjiOperator
        ? require('./realms.cjs').roleLabel(role(t.tianjiOperator))
        : "",
      tianJiLock: require("./tianji-locks.cjs").rows(t),
    },
    MapGearList: require('./pillar-gears.cjs').rows(t),
    FiveLinesDiagramData: require("./five-elements.cjs").data(t),
    eightDiagramsInfo: require("./bagua.cjs").data(t),
    PickedList: [],
    exploreBoxInfo: require('./shadow-valley.cjs').boxData(t),
    statueInfo: require('./shadow-valley.cjs').statueData(t),
    exchangeInfo: require('./dungeon-exchange.cjs').remaining(t),
  };
}
function sendRole(id, name, data) {
  for (const p of peers) if (p.roleID === Number(id)) p.send(name, data);
}
function broadcast(t, name, data) {
  for (const id of t.members) sendRole(id, name, data);
}
function membersReady(t) {
  return [...t.members].every(id => id === t.leader || t.ready.has(id));
}
// copyconstant.sigh / 4240. Only a party waiting for its leader in the
// lobby gets this clock. Retrying Ready cannot renew it.
function refreshLeaderWait(t) {
  const waiting = !t.entered && t.members.size > 1 && membersReady(t);
  if (t.leaderWait && (!waiting || t.leaderWait.leader !== t.leader)) {
    t.leaderWait.timer.cancel();
    t.leaderWait = null;
  }
  if (!waiting || t.leaderWait) return;
  const wait = t.leaderWait = {leader:t.leader, deadline:Date.now()+300000};
  wait.timer = groupDeadline(wait.deadline, () => store.withGlobal(() => expireLeaderWait(t, wait)));
  // WorldChatModel and TeamChatRender both map team event 12 to text 4240.
  broadcast(t, 'ChatMessageNotify', {
    chatChannel: protocols().ChatChannel.TeamChannel,
    chatMessageItem: {SenderId:0, SenderName:'', sendTime:Math.floor(Date.now()/1000),
      SendContext:'[ten]{"TeamEventType":12,"TeamEventParam":""}[/ten]'},
  });
}
function expireLeaderWait(t, wait = t.leaderWait) {
  if (!wait || t.leaderWait !== wait || teams.get(t.id) !== t ||
      t.entered || t.leader !== wait.leader || !membersReady(t) || Date.now() < wait.deadline) return;
  leave(t, wait.leader, 10);
}
function sync(t) {
  t.appearanceSignatures = Object.fromEntries(
    [...t.members].map((id) => [id, appearanceSignature(id)]),
  );
  broadcast(t, "TeamInfo", info(t));
  for (const id of t.members) updateSceneTeam(id, t);
}
function appearanceSignature(id) {
  const r = role(id);
  return JSON.stringify([
    r.equipments,
    r.inheritObj,
    r.titivateObj,
    [3, 20, 21, 23, 39, 41, 42].map((i) => r.baseValueAy[i]),
    r.PlayerEquip[r.equipments[1]],
  ]);
}
function refreshAppearance(id) {
  const t = teamOf(id);
  if (t && t.appearanceSignatures?.[id] !== appearanceSignature(id)) sync(t);
}
function updateSceneTeam(id, t) {
  for (const peer of peers)
    if((peer.serverID||1)===(role(id).serverID||1)||t?.members.has(peer.roleID))
    peer.send("SceneRoleTeamUpdate", {
      RoleId: Number(id),
      TeamId: t?.id || 0,
      TeamLeaderFlag: t?.leader === Number(id) ? 1 : 0,
    });
}
function login(c) {
  const t = teamOf(c.roleID);
  c.send("LoginRes", {
    Ret: 0,
    teamId: t?.id || 0,
    CopyPreInfo: Object.values(sys.copyconstant)
      .filter((x) => x.type !== 99)
      .map((x) => ({
        CopyType: x.type,
        teamCopyLeftCount: 99,
        teamCopyPrivateProgress: 0,
      })),
  });
  if (t) {
    c.send("TeamInfo", info(t));
    if (t.bossPending && hell.sameMode(t,c)) require('./battle/group-protocol.cjs').resumeReady(t,c);
  }
  c.send('WuLinPostAddr',{wuLinPostAddr:'/online/tournament'});
}
function join(t, id) {
  if (teamOf(id) || t.members.size >= 4 || t.bossPending) return false;
  if (t.shengyuanHell && !hell.canJoin(t, role(id), peers)) return false;
  t.members.add(Number(id));
  t.applicants.delete(Number(id));
  refreshLeaderWait(t);
  sync(t);
  return true;
}
function stopBattleTimers(t) {
  const queue=require('./battle/group-queue.cjs');
  if(t.groupBattle)queue.stop(t.groupBattle);
  for(const room of Object.values(t.soloBattles||{}))queue.stop(room);
}
function leave(t, id, reason = 2) {
  if(t.bossPending)require('./battle/group-protocol.cjs').cancelReady(t,id);
  if(t.groupBattle?.players?.[id])require('./battle/group-engine.cjs').leaveBattle(t,id);
  if(t.soloBattles?.[id]){
    require('./battle/group-engine.cjs').leaveBattle(t,id,t.soloBattles[id]);
    delete t.soloBattles[id];
  }
  if (t.entered && t.copyType === 5) require('./dungeon-exchange.cjs').clear(t, id, items => sendRole(id, 'ItemConsumeNotify', { ItemInfoList: items }));
  if (t.tianjiOperator === id) t.tianjiOperator = 0;
  if (t.shengyuanHell && t.fiveElements?.FiveLinesDiagramOperatorId === id) {
    t.fiveElements = null;
    broadcast(t, 'ResetObsAndGear', {ResetType:0});
  }
  t.members.delete(id);
  t.ready.delete(id);
  updateSceneTeam(id, null);
  sendRole(id, "QuitTeamNotify", {
    Reason: reason,
    LeaderName: require('./realms.cjs').roleLabel(role(t.leader)),
  });
  if (!t.members.size) teams.delete(t.id);
  else {
    if (t.leader === id) {
      t.leader = [...t.members][0];
      t.ready.delete(t.leader);
    }
    refreshLeaderWait(t);
    sync(t);
  }
}
function sceneInfo(c) {
  const team = teamOf(c.roleID),m = member(c.roleID, team, !!team?.entered&&dungeonScene(c)),
    d = m.MemberExtendData;
  return {
    sceneRoleInfo: {
      ...d,
      roleID: c.roleID,
      roleName: m.RoleName,
      TeamId: teamOf(c.roleID)?.id || 0,
      TeamLeaderFlag: teamOf(c.roleID)?.leader === c.roleID ? 1 : 0,
    },
    mapPosX: c.x || 0,
    mapPosY: c.y || 0,
  };
}
function dungeonScene(c){return !lobbyMaps.has(c.scene)&&isCopyScene(c.scene);}
function sameScene(a,b){
  if(!a.scene||a.scene!==b.scene)return false;
  if(a.scene===hell.rule.lobby&&!hell.sameMode(a,b))return false;
  const isDungeon=dungeonScene(a);
  if(!isDungeon)return (a.serverID||1)===(b.serverID||1);
  const ta=teamOf(a.roleID),tb=teamOf(b.roleID);
  return !!ta&&ta===tb&&ta.entered;
}
function leaveScene(c){
  for(const p of peers)if(p!==c&&sameScene(p,c))p.send('LeaveMapNotify',{roleId:c.roleID,sceneId:c.scene});
  c.scene=0;
}
function enter(c, map, x, y) {
  const oldMap=c.scene;
  leaveScene(c);
  c.scene = Number(map);
  const team=teamOf(c.roleID);
  if(team){team.occupiedMaps=new Set([...peers].filter(p=>p!==c&&team.members.has(p.roleID)).map(p=>p.scene));require('./shadow-valley.cjs').enter(team,c,c.scene,oldMap,broadcast);}
  c.x = Number(x) || 0;
  c.y = Number(y) || 0;
  c.send("EnterMapRes", { ret: 0, MapId: c.scene });
  c.send("EnterMapNotify", {
    mapId: c.scene,
    sceneId: c.scene,
    scenePosX: c.x,
    scenePosY: c.y,
  });
  c.send("MapRoleInfoNotify", {
    mapRoleInfo: [...peers]
      .filter((p) => p !== c && sameScene(p,c))
      .map(sceneInfo),
  });
  for (const p of peers)
    if (p !== c && sameScene(p,c))
      p.send("MapRoleInfoNotify", { mapRoleInfo: [sceneInfo(c)] });
}
function openGear(team,client,gear){
  if(!team?.entered||!gear)return false;
  if(gear.type===6&&team.copyType!==4)return false;
  if([10,11,13].includes(gear.type)&&team.copyType!==5)return false;
  if(team.gears.includes(gear.id))return true;
  switch(gear.type){
    case 2:return require('./pillar-gears.cjs').open(team,client,gear,broadcast);
    case 4:case 5:return team.killed.includes(gear.parameter[0]);
    case 6:return require('./tianji-locks.cjs').skip(team,client,gear,broadcast);
    case 7:return false; // Five-element switches use GearStatusSetReq.
    case 8:return true;
    case 9:return gear.parameter.some(n=>team.killed.includes(n));
    case 10:return require('./shadow-valley.cjs').statueSolved(team,gear);
    case 11:return team.bagua?.status.length===8&&team.bagua.status.every(s=>s===1);
    case 13:return require('./shadow-valley.cjs').openGear(team,client,gear,broadcast);
    default:return false;
  }
}
function handle(c, name, d, clients) {
  peers = clients;
  const t = teamOf(c.roleID),
    id = c.roleID;
  // A second socket (or a delayed invitation) cannot change a team's
  // difficulty. Leave requests remain usable after reconnecting elsewhere.
  if (t && !hell.sameMode(t,c) && ['OpenTeamCopyReq','ResetTeamCopyPrivateProgressReq',
      'TeamReadyReq','OpenGearReq','HandleApplyJoinTeamReq','InviteJoinTeamReq'].includes(name)) {
    c.send(name.replace(/Req$/, 'Res'), {Ret:1});
    return true;
  }
  if (t && !hell.sameMode(t,c) && ['OpenTianJiKeyHoleReq','OpenFiveLinesDiagramReq',
      'UploadPathSegmentReq','GearStatusSetReq'].includes(name)) {
    c.send(name.replace(/Req$/, 'Res'), {error:1});
    return true;
  }
  if(require('./shadow-valley.cjs').handle(c,name,d,t,broadcast))return true;
  switch (name) {
    case "CreateTeamReq":
      if (t || (c.shengyuanHell && (c.copyType !== hell.rule.copyType || !hell.qualified(role(id))))) {
        c.send("CreateTeamRes", { Ret: 1 });
        return true;
      }
      {
        const n = {
          id: ++serial,
          leader: id,
          members: new Set([id]),
          ready: new Set(),
          applicants: new Set(),
          declaration: c.shengyuanHell ? hell.rule.title : "一起闯荡江湖",
          shengyuanHell: !!c.shengyuanHell,
          killed: [],
          gears: [],
          bosses: {},
          copyType: c.copyType || 1,
        };
        teams.set(n.id, n);
        c.send("CreateTeamRes", { Ret: 0, TeamId: n.id });
        sync(n);
      }
      return true;
    case "SceneTeamBriefReq":
      c.send("SceneTeamBriefRes", {
        Ret: 0,
        TeamBriefList: [...teams.values()].filter(n => hell.sameMode(n,c) && !(n.shengyuanHell && n.entered)).map(brief),
      });
      return true;
    case "JoinTeamReq": {
      const n = teams.get(Number(d.TeamId));
      if (!n || t || n.members.size >= 4 || !hell.sameMode(n,c) ||
          (n.shengyuanHell && !hell.canJoin(n,role(id),peers))) {
        c.send("JoinTeamRes", { Ret: 1 });
        return true;
      }
      const existing = n.applicants.has(id);
      n.applicants.add(id);
      c.send("JoinTeamRes", { Ret: 0 });
      if (!existing) sendRole(n.leader, "ApplyInfo", application(id));
      return true;
    }
    case "HandleApplyJoinTeamReq": {
      if (!t || t.leader !== id || !t.applicants.has(Number(d.RoleId))) {
        c.send("HandleApplyJoinTeamRes", { Ret: 1 });
        return true;
      }
      // Original ApplyRender binds the Y (accept) button to Operator 0.
      if (Number(d.Operator) === 0) {
        if (!join(t, Number(d.RoleId))) {
          c.send("HandleApplyJoinTeamRes", { Ret: 1, RoleId: d.RoleId });
          return true;
        }
      } else t.applicants.delete(Number(d.RoleId));
      c.send("HandleApplyJoinTeamRes", { Ret: 0, RoleId: d.RoleId });
      sendRole(Number(d.RoleId), "ApplyJoinTeamAnswer", {
        Operator: d.Operator,
        LeaderName: require('./realms.cjs').roleLabel(role(id)),
      });
      return true;
    }
    case "InviteJoinTeamReq": {
      const target = Number(d.TargetRoleId),
        ok =
          t &&
          t.leader === id &&
          t.members.size < 4 &&
          !teamOf(target) &&
          [...peers].some((p) => p.roleID === target && hell.sameMode(p,t)) &&
          (!t.shengyuanHell || hell.canJoin(t,role(target),peers));
      if (ok) {
        t.invites ||= new Set();
        t.invites.add(target);
        sendRole(Number(d.TargetRoleId), "InviteJoinTeamNotify", {
          TeamBrief: brief(t),
        });
      }
      c.send("InviteJoinTeamRes", { Ret: ok ? 0 : 1 });
      return true;
    }
    case "AnswerInviteJoinTeamReq": {
      const n = teams.get(Number(d.TeamId)),
        invited = hell.sameMode(c,n) && n?.invites?.delete(id),
        ok =
          invited &&
          (Number(d.Answer) === 1 || (Number(d.Answer) === 0 && join(n, id)));
      c.send("AnswerInviteJoinTeamRes", { Ret: ok ? 0 : 1 });
      if (ok)
        sendRole(n.leader, "AnswerInviteJoinTeamNotify", {
          Answer: Number(d.Answer) === 0 ? 1 : 0,
          RoleName: require('./realms.cjs').roleLabel(role(id)),
        });
      return true;
    }
    case "QuitTeamReq":
      if (t) leave(t, id);
      c.send("QuitTeamRes", { Ret: 0 });
      return true;
    case "KickOutTeamReq":
      if (t && t.leader === id && t.members.has(Number(d.KickOutRoleId)) && Number(d.KickOutRoleId) !== id)
        leave(t, Number(d.KickOutRoleId));
      c.send("KickOutTeamRes", { Ret: 0 });
      return true;
    case "SetTeamDeclarationReq":
      if (t && t.leader === id) {
        t.declaration = String(d.Declaration || "").slice(0, 100);
        broadcast(t, "TeamDeclarationUpdate", { Declaration: t.declaration });
      }
      c.send("SetTeamDeclarationRes", { Ret: 0 });
      return true;
    case "SetRoleSlotReq":
      if (t) broadcast(t, "RoleSlotUpdate", { RoleSlot: d.RoleSlot });
      return true;
    case "TeamReadyReq":
      if (![0,1].includes(Number(d.Ready)) ||
          (t?.shengyuanHell && Number(d.Ready) === 1 && !hell.qualified(role(id)))) {
        c.send('TeamReadyRes', {Ret:1});
        return true;
      }
      if (t) {
        if (Number(d.Ready) === 1) t.ready.add(id);
        else t.ready.delete(id);
        refreshLeaderWait(t);
        broadcast(t, "TeamMemberUpdate", {
          UpdateType: 8,
          TeamMember: member(id, t),
        });
      }
      c.send("TeamReadyRes", { Ret: t ? 0 : 1 });
      return true;
    case "OpenTeamCopyReq": {
      if(t?.leaderWait)expireLeaderWait(t);
      if (!t || t.leader !== id) {
        c.send('ErrorNotify', {error:protocols().Error.TeamCopy_NoTeamOrNotTeamLeader});
        c.send("OpenTeamCopyRes", { Ret: 1 });
        return true;
      }
      const cfg = Object.values(sys.copyconstant).find(
        (x) => x.type === c.copyType && x.type !== 99,
      );
      if (!cfg || (t.shengyuanHell && (cfg.type !== hell.rule.copyType ||
          !hell.canOpen(t, role, peers)))) {
        c.send("OpenTeamCopyRes", { Ret: 1 });
        return true;
      }
      if (t.entered && t.copyType===hell.rule.copyType && cfg.type===t.copyType) {
        // Opening is idempotent. Do not return fighters to the first room.
        c.send("OpenTeamCopyRes", {Ret:0});
        sync(t);
        return true;
      }
      const switching=t.copyType!==cfg.type;
      const [item,n]=cfg.item;
      // A failed ticket check must not erase the current copy's progress.
      if (switching||!t.entered) {
        if (!membersReady(t)) {
          c.send('ErrorNotify', {error:protocols().Error.TeamCopy_SomeMemberNotReady});
          c.send("OpenTeamCopyRes", { Ret: 1 });
          return true;
        }
        if ([...t.members].some(id=>{
          const count=role(id).itemObj[item];
          return !Number.isSafeInteger(count)||count<n;
        })) {
          c.send('ErrorNotify', {error:protocols().Error.TeamCopy_CopyItemNotEnough});
          c.send("OpenTeamCopyRes", { Ret: 1 });
          return true;
        }
        store.updateMany([...t.members],roles=>{
          for(const member of Object.values(roles)){
            if((member.itemObj[item]||0)<n)throw Error('副本门票不足');
            member.itemObj[item]-=n;
          }
        });
      }
      if (switching) {
        if (t.bossPending) require('./battle/group-protocol.cjs').cancelReady(t,id);
        stopBattleTimers(t);
        t.copyType = cfg.type;
        t.killed = [];
        t.gears = [];
        t.tianjiLocks = {};
        t.tianjiOperator = 0;
        t.bagua = null;
        t.statueInfo = null;
        t.skillExchanges = null;
        t.skillExchangeOwners = null;
        t.exploreBoxes = null;
        t.pendingVines = {};
        t.fiveElements = null;
        t.bosses = {};
        t.groupBattle = null;t.soloBattles={};
        t.entered = false;
        t.epoch = Date.now();
      }
      if (!t.entered) {
        if (t.shengyuanHell) {
          t.epoch = require('node:crypto').randomUUID();
        }
        t.entered = true;
        t.ready.clear();
        refreshLeaderWait(t);
        for (const id of t.members) {
          sendRole(id, "ItemConsumeNotify", {
            ItemInfoList: [{ ItemId: item, ItemCount: n }],
          });
        }
      }
      c.send("OpenTeamCopyRes", { Ret: 0 });
      sync(t);
      for (const p of peers) {
        if (!t.members.has(p.roleID) || !hell.sameMode(p,t)) continue;
        const {map,x,y}=hell.rule.landing;
        if (t.copyType===hell.rule.copyType) enter(p,map,x,y);
        else enter(p,cfg.entrance,...cfg.coordinate);
      }
      return true;
    }
    case "EnterTeamMapReq":
      if (Number(d.mapId)===hell.rule.sea ||
          ((t?.shengyuanHell || c.shengyuanHell) && (!hell.sameMode(t,c) || !hell.canVisit(t,Number(d.mapId))))) {
        c.send('EnterTeamMapRes',{Ret:1});
        return true;
      }
      if (t) {
        c.send("EnterTeamMapRes", { Ret: 0 });
        enter(c, d.mapId, d.mapPosX, d.mapPosY);
      }
      return true;
    case "ResetTeamCopyPrivateProgressReq":
      if (t && t.leader === id) {
        if (t.bossPending) require('./battle/group-protocol.cjs').cancelReady(t,id);
        stopBattleTimers(t);
        t.ready.clear();
        refreshLeaderWait(t);
        t.killed = [];
        t.gears = [];
        t.tianjiLocks = {};
        t.tianjiOperator = 0;
        t.bagua = null;
        t.statueInfo = null;
        t.exploreBoxes = null;
        t.pendingVines = {};
        t.fiveElements = null;
        t.bosses = {};
        t.groupBattle = null;t.soloBattles={};
        t.entered = false;
        t.epoch = Date.now();
        sync(t);
      }
      c.send("ResetTeamCopyPrivateProgressRes", { Ret: 0 });
      return true;
    case "OpenGearReq": {
      // The two Tiger Mountain difficulties share replacement NPC IDs.
      // Resolve the scene first, including retries on an already opened door.
      const gear = Object.values(sys.gear).find(
        (g) => c.scene===g.map && (
          Number(g.id) === Number(d.gearId) ||
          Number(g.replace) === Number(d.gearId)),
      );
      const allowed=openGear(t,c,gear);
      if (allowed && allowed!=='encounter' && !t.gears.includes(gear.id)) {
        t.gears.push(gear.id);
        broadcast(t, "OpenGearNotify", { gearId: gear.id, roleId: id });
      }
      c.send("OpenGearRes", { Ret: allowed ? 0 : 10197 });
      return true;
    }
    case "OpenTianJiKeyHoleReq":
      require("./tianji-locks.cjs").open(t, c, d, broadcast);
      return true;
    case "OpenFiveLinesDiagramReq":
    case "UploadPathSegmentReq":
    case "GearStatusSetReq":
      return require("./five-elements.cjs").handle(t, c, name, d, broadcast);
    case "EightDiagramsActivateReq":
      if (t) require("./bagua.cjs").open(t, c, d, broadcast);
      return true;
    case "QuitTeamCopyReq": {
      const cfg = Object.values(sys.copyconstant).find(
        (x) => x.type === (t?.copyType || 1),
      );
      c.send("QuitTeamCopyRes", { Ret: 0 });
      enter(c, cfg.id, ...cfg.point);
      if (t) leave(t,id);
      return true;
    }
    case "MapJamStatusReq": {
      const cfg = Object.values(sys.copyconstant).find(
        (x) => x.type === (c.copyType || 1),
      );
      c.send("MapJamStatusRes", {
        ret: 0,
        mapJamInfo: [
          { sceneID: cfg.id, status: 1, RoleCount: peers.size, RoleLimit: 100 },
        ],
      });
      return true;
    }
    case "EnterMapReq":
      if (Number(d.sceneId)===hell.rule.sea ||
          ((t?.shengyuanHell || c.shengyuanHell) && isCopyScene(d.sceneId) &&
          ((t && !hell.sameMode(t,c)) || !hell.canVisit(t,Number(d.sceneId)) || !hell.qualified(role(id))))) {
        c.send('EnterMapRes',{ret:1});
        return true;
      }
      if (t?.copyType===hell.rule.copyType && t.entered && Number(d.sceneId)===hell.rule.lobby) {
        // A reconnect selects a line again. Restore the unlocked room without
        // moving any other member, re-opening the copy or charging a ticket.
        const leader = [...peers].find(p=>p!==c && p.roleID===t.leader && hell.sameMode(t,p) &&
          hell.canResume(t,p.scene) && !p.socket?.destroyed);
        const {map,x,y}=hell.rule.landing;
        if (leader) enter(c,leader.scene,leader.x,leader.y);
        else enter(c,map,x,y);
        return true;
      }
      enter(c, d.sceneId, d.mapPosX, d.mapPosY);
      return true;
    default:
      return false;
  }
}
function setPeers(clients) {
  peers = clients;
}
function isCopyScene(map) {
  return require('./config/battle-config.json').tables.map[map]?.type1 === 2;
}
module.exports = {
  handle,
  login,
  setPeers,
  activeMap(role, mode) {
    return [...peers].find(c => c.roleID === role.roleID && (c.serverID || 1) === (role.serverID || 1) &&
      c.scene && (!mode || hell.sameMode(mode,c)) && !c.socket?.destroyed)?.scene;
  },
  teamOf,
  teams,
  sendRole,
  broadcast,
  info,
  member,
  refreshAppearance,
  enter,
  sameScene,
  leaveScene,
};
// Dungeon teams belong to the shared service. Their members retain their own
// immutable home server; only this boundary permits multi-server transactions.
for(const [name,fn] of Object.entries(module.exports))
  if(typeof fn==='function')module.exports[name]=(...args)=>store.withGlobal(()=>fn(...args));
