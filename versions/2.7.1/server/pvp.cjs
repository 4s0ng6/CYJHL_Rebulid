const crypto = require("crypto"),
  store = require("./store.cjs"),
  runtime = require("./battle-runtime.cjs"),
  revisions = require('./battle/role-revisions.cjs'),
  skillActions = require('./battle/skill-actions.cjs');
const wireJSON = (value) =>
  Buffer.from(
    JSON.stringify(value).replace(
      /[^\x00-\x7f]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    ),
  );
const waiting = new Map(),
  rooms = new Map(),
  rankBattles = new Map(), invitations=new Map();
let serial = 1;
const rankedType = type => [4,6,7].includes(Number(type));
const matchView=require('./cross-match.cjs');
const offlineAfter=6000, robotAfter=100000, previewFor=5000;
const crossType = type => rankedType(type)||[9,10,11,12].includes(Number(type));
const inRoom = (room, fn) => crossType(room.type) ? store.withGlobal(fn) : store.withServer(room.serverID || 1, fn);
function crossState(id){
  return store.withRole(id,()=>{
    require('./cross-pvp-settlement.cjs').persist(id);
    const role=store.get(),state=require('./cross-pvp-rating.cjs').state(role);
    if(role.crossPvp===undefined)store.update(next=>{next.crossPvp=state;});
    return state;
  });
}
function busy(id){return [...new Set(rooms.values())].some(room=>!room.done&&[room.data.AttckData.roleID,room.data.EnemyData.roleID].some(value=>Number(value)===Number(id)));}
function role(id) {
  return store.withRole(id, () => store.get());
}
function card(r) {
  const b = r.baseValueAy;
  const entity=runtime.player(r),innerFusion=require('./inner-fusion.cjs').battleProjection(r);
  return {
    eRet: 1,
    ...require('./realms.cjs').roleInfo(r),
    localDisplayAge:entity.getDisplayAge(), innerFusion,
    ...(!r.skillMap[1124]?.[0] && innerFusion?.traitIds.includes('1124:3') ?
      {localBorrowedColdLevel:entity.getSkillLv(1124)} : {}),
    ohterInfo: {
      id: r.roleID,
      name: require('./realms.cjs').global()?require('./realms.cjs').roleLabel(r):b[1],
      ...require('./realms.cjs').roleInfo(r),
      sex: b[3],
      school: b[23],
      age: b[20],
      totalGameTime: b[36],
      youngTimes: require('./age-consumables.cjs').value(r),
      baseGengu: b[39],
      numDeaths: b[41],
      appearBase: b[21],
      numStuffed: b[42],
      artLevel: Math.max(...Object.values(r.skillMap).map((v) => v[0])),
      exp: b[18],
      power: 10,
      inherit: Object.fromEntries(
        Object.entries(r.inheritObj || {}).map(([id, value]) => [
          id,
          Array.isArray(value) ? value[0] : value,
        ]),
      ),
      titivateObj: structuredClone(r.titivateObj || {}),
    },
    bodyType: r.bodyType || 0,
    sycnType: r.sycnType || 0,
    mountsObj: r.mountsObj || { e: 0 },
    equipTitle: r.equipTitle || 0,
    skillMap: r.skillMap,
    equipments: r.equipments,
    equips: r.PlayerEquip,
    soulData: require('./role-gems.cjs').crystals(r),
    inheritDetails: structuredClone(r.inheritObj || {}),
    gemData: require("./role-gems.cjs").crystals(r),
    WeapToSkill: r.WeapToSkill || { 2: 7, 3: 8, 4: 1 },
    titivateObj: r.titivateObj || {},
    friendPartners: [],
    seniorSchool: r.goodAndEvilData?.type || 0,
    cycleObj: (()=>{const c=require('./progression.cjs').cycle(r);return c[0]>0?[c[0],c[2][0]]:[];})(),
  };
}
function route(method, p) {
  const r = store.get();
  switch (method) {
    case 'localPvpAction': {
      const room=rooms.get(r.roleID);
      // The original protobuf has only action/actor fields, so the paired
      // HTTP bridge supplies an instance ID before we inspect the live room.
      if(!room||p.localPvpBattleID!==room.data.localPvpBattleID)
        return {eRet:2,localBattleRejected:true,message:'对战已经结束或切换，请重新读档'};
      if(room.previewUntil)return {eRet:2,message:'正在显示匹配对手'};
      if(!current(room))return {eRet:2,localBattleRejected:true,message:'角色资料已更新，本次对战已取消，请重新读档'};
      const client=room.clients.find(c=>c.roleID===r.roleID&&!c.socket.destroyed);
      if(!client)return {eRet:2,localBattleRejected:true,message:'对战连接已断开，请重新读档'};
      if(!Number.isSafeInteger(p.localPvpStep)||p.localPvpStep!==room.step)
        return {eRet:2,message:'对战回合已经更新，请等待同步'};
      if(!apply(room,client,p))return {eRet:2,...(room.rejected?{localBattleRejected:true}:{}),message:room.rejected?'角色资料已更新，本次对战已取消，请重新读档':'当前不能执行该对战动作'};
      return {eRet:1,localPvpBattleID:room.data.localPvpBattleID,localPvpStep:room.step};
    }
    case 'AddSubtitleReq':return {eRet:1,user_id:r.roleID,user_name:r.baseValueAy[1],unique_user_id:r.roleID,unique_user_name:require('./realms.cjs').roleLabel(r),sign:'local-session'};
    case "sycnPlayerItemData":
      return {
        eRet: 1,
        itemObj: structuredClone(r.itemObj),
        equipments: structuredClone(r.equipments),
        equips: structuredClone(r.PlayerEquip),
        gemData: structuredClone(r.gemData || {}),
        inherit: structuredClone(r.inheritObj || {}),
        hp:r.baseValueAy[27],hplimit:r.baseValueAy[28],mp:r.baseValueAy[29],
      };
    case "FindFriendByID":
    case "LookOther": {
      try {
        return card(role(p.otherID));
      } catch {
        return { eRet: 2 };
      }
    }
    case "rankList": {
      const all = require('./pvp-ladder.cjs').list()
        .map((r, i) => ({
          roleId: r.roleID,
          rankNum: i + 1,
          roleName: r.baseValueAy[1],
          roleRace: r.baseValueAy[23],
          roleLevel: Math.max(...Object.values(r.skillMap).map((v) => v[0])),
          seniorSchool: r.goodAndEvilData?.type || 0,
        }));
      return {
        eRet: 1,
        CDTime: 0,
        rankList: Object.fromEntries(
          all.slice(0, 10).map((x) => [x.rankNum, x]),
        ),
        myRank: Object.fromEntries(
          require('./pvp-ladder.cjs').challengeWindow(r.roleID)
            .map(role=>all.find(x=>x.roleId===role.roleID))
            .map(x=>[x.rankNum,x]),
        ),
      };
    }
    case "ChallengePVP": {
      let target;
      try {
        target = role(p.otherRoleID);
      } catch {
        return { eRet: 2 };
      }
      if (!require('./pvp-ladder.cjs').canChallenge(r.roleID,target.roleID)) return { eRet: 2 };
      const seed=crypto.randomInt(1,0x7fffffff),id=crypto.randomUUID();
      const attack=runtime.snapshot(r),enemy=runtime.snapshot(target),bs=runtime.create(attack,enemy,seed,{autoEnemy:true});
      bs.start();
      rankBattles.set(r.roleID, { id,target: target.roleID, at: Date.now(),seed,attack,enemy,
        artifactRules:require('../client/rules/shengyuan-artifacts.js').VERSION,binding:revisions.capture([r.roleID,target.roleID]) });
      return {
        eRet: 1,
        localRankBattleID:id,
        randSeed:seed,
        RandSeed:seed,
        AttckData: attack,
        EnemyData: enemy,
      };
    }
    case "NewPVPBattleResult": {
      const pending = rankBattles.get(r.roleID);
      if (!pending || p.localRankBattleID!==pending.id || p.seed!==pending.seed || Date.now() - pending.at > 1800000)
        return {eRet:2,localBattleRejected:true,message:'对战已经结束或切换，请重新读档'};
      if(!revisions.matches(pending.binding)){
        rankBattles.delete(r.roleID);
        return {eRet:2,localBattleRejected:true,message:'角色资料已更新，本次对战已取消，请重新读档'};
      }
      if(!Array.isArray(p.actionArr)||p.actionArr.length>1000)return {eRet:2,message:'对战记录无效'};
      // Replay into a fresh battle, so rejected or partial uploads never advance a room.
      const bs=runtime.create(pending.attack,pending.enemy,pending.seed,{autoEnemy:true});
      bs.start();
      const log=[];
      for(const action of p.actionArr){
        if(bs.over)break;
        if(String(action.id).split('#')[0]!==String(r.roleID)||String(bs.attacker.battleID)!==String(action.id)&&![0,4].includes(action.t))return {eRet:2};
        if(action.t===1){const e=bs.getPlayer(String(action.id)),id=Number(action.skillID),message=skillActions.validate(e,id);if(message)return {eRet:2,message};bs.castSkill(String(action.id),id,0,action.useMp||0);}
        else if(action.t===3)bs.breathe(String(action.id));
        else if(action.t===4)bs.concede(String(action.id));
        else if(action.t===0)bs.escape(String(action.id));
        else if(action.t===6){const from=bs.getPlayer(String(action.id)),to=bs.getPlayer(String(action.newId));if(!bs.entityAs.includes(from)||!bs.entityAs.includes(to)||!bs.switchPlayer(String(action.id),String(action.newId)))return {eRet:2};}
        else return {eRet:2};
        bs.flush();
        log.push({ActionType:action.t,JsonData:{battleData:{RoleID:String(action.id).split('#')[0],Action:action.t===4?13:action.t,ParamID:String(action.t===6?action.id:action.skillID||0),ParamID1:String(action.t===6?action.newId:action.useMp||0),ParamID2:String(action.id),atker:String(bs.attacker.battleID)},round:bs.turn,over:bs.over}});
      }
      if(!bs.over)return {eRet:2,message:'战斗尚未结束'};
      rankBattles.delete(r.roleID);
      if(String(bs.finTarget).split('#')[0]===String(r.roleID)&&!bs.esced)require('./pvp-ladder.cjs').win(r.roleID,pending.target);
      require('./pvp-records.cjs').save({AttckData:pending.attack,EnemyData:{...pending.enemy,auto:1},RandSeed:pending.seed,localArtifactRules:pending.artifactRules},log,Number(String(bs.finTarget).split('#')[0]),4,{source:'offline',kind:'local-ranked',battleID:pending.id});
      store.update((r) => {
        r.localRankWins = (r.localRankWins || 0) + (String(bs.finTarget).split('#')[0]===String(r.roleID)&&!bs.esced ? 1 : 0);
        const main=bs.entityAs[0]||bs.entityA;
        const full=runtime.limits(r);r.baseValueAy[27]=r.baseValueAy[28]=full.hp;r.baseValueAy[29]=full.mp;
      });
      return {
        eRet: 1,
        CDTime: 0,
        rankChanged:true,
        hp: store.get().baseValueAy[27],
        mp: store.get().baseValueAy[29],
        hplimit: store.get().baseValueAy[28],
      };
    }
    case "jionChatPkServer":
      crossState(r.roleID);
      return {
        eRet: 1,
        newAcc: r.baseValueAy[0],
        agreeOfflineMatch: true,
        signData: {
          roleUniqueId: r.roleID,
          roleName: r.baseValueAy[1],
          roleLevel: require('./martial-evaluation.cjs').level(r),
          rolePowerLevel: 10,
          serverId: r.serverID || 1,
        },
      };
    case "ChatPkActivity":
      return { eRet: 1, option: 0, NpcId: 0 };
    case "cancelChatPk": {
      // The native client also sends an ordered socket cancellation. This
      // independent HTTP acknowledgement may arrive after a subsequent join.
      const c=waiting.get(r.roleID);
      if(c&&c.matchAttempt===(p.localMatchAttempt??0))cancelMatch(c);
      return { eRet: 1 };
    }
    case "receiveChatPkSportsPointAward":
      return { eRet: 0, localUnsupported:true, message:'跨服竞技奖励规则尚未核实，当前不开放领取' };
    case "getChatPkAward": {
      const rating=crossState(r.roleID);
      return { eRet: 1, score:rating.score,rank:0,ranking:0,
        chatPkAward_show:{coins:[0,0],potentials:[0,0],exp:[0,0],currency:[0,0]},
        maxPkAward:[0,0,0,0],currentSportsPoint:rating.sportsPoint };
    }
    case 'receiveChatPkAward':return {eRet:0,message:'当前没有可领取的对战奖励'};
    default:
      return null;
  }
}
function rpc(method,p){
  const result=route(method,p);
  if(result&&method==='ChallengePVP')result.localRankBattleRequestID=p.localRankBattleRequestID;
  if(result&&method==='NewPVPBattleResult')result.localRankBattleID=p.localRankBattleID;
  return result;
}
function send(room, name, value) {
  for (const c of room.clients) if (!c.socket.destroyed) c.send(name, value);
}
function current(room) {return inRoom(room,()=>currentRoom(room));}
function currentRoom(room) {
  if(room.done)return false;
  if(!room.rejected&&revisions.matches(room.binding))return true;
  if(!room.rejected){
    room.rejected=true;
    send(room,'ActionRes',{Ret:0,type:room.type,BattleNetRound:room.step,
      JsonData:wireJSON({localPvpBattleID:room.data.localPvpBattleID,localBattleRejected:true,message:'角色资料已更新，本次对战已取消，请重新读档'})});
  }
  // A failed tournament write leaves its playing fixture and this rejected
  // room available for retry. It never permits actions or awards in between.
  if(room.tournament)try{require('./tournament.cjs').invalidateBattle(room.tournament,room.id);}
  catch(error){console.error('PVP invalidation',error.message);return false;}
  room.done=true;
  for(const [id,value]of rooms)if(value===room)rooms.delete(id);
  return false;
}
function finish(room) {return inRoom(room,()=>finishRoom(room));}
function finishRoom(room) {
  if (!current(room)) return false;
  const winner=Number(String(room.bs.finTarget).split('#')[0]);
  const ranked=rankedType(room.type)&&!room.tournament;
  if(!ranked)room.recordID ||= require('./pvp-records.cjs').save(room.data,room.records,winner,room.type,{source:room.offline?'offline':'live',kind:room.tournament?'tournament':'local-duel',global:crossType(room.type),serverID:room.serverID,battleID:room.data.localPvpBattleID});
  const participants=[room.data.AttckData.roleID,room.data.EnemyData.roleID].map(Number);
  if(!room.rolesSettled){
    const savedParticipants=room.robot?[participants[0]]:participants;
    store.updateMany(savedParticipants,roles=>{for(const id of savedParticipants){const r=roles[id];
        const full=runtime.limits(r);r.baseValueAy[27]=r.baseValueAy[28]=full.hp;r.baseValueAy[29]=full.mp;
        if(room.tournament||ranked)continue;
        const stats=require('./online-ranks.cjs').localStats(r);
        stats.wins+=winner===r.roleID?1:0;stats.losses+=winner&&winner!==r.roleID?1:0;
        stats.draws+=winner?0:1;stats.streak=winner===r.roleID?stats.streak+1:0;r.localPvp=stats;
        r.lastPvp = { room: room.id, winner, at: Date.now(),opponent:participants.find(x=>x!==r.roleID) };
    }
    if(ranked)room.scoreChanges=require('./cross-pvp-settlement.cjs').apply(roles,room,winner,room.finishedAt||(room.finishedAt=Date.now()));
    });room.rolesSettled=true;
  }
  if(ranked){
    room.recordID ||= require('./cross-pvp-settlement.cjs').persist(participants[0],room.data.localPvpBattleID);
    if(!room.recordID)throw Error('跨服结算录像尚未保存');
  }
  if(room.tournament)require('./tournament.cjs').finish(room.tournament,room.expired?0:winner,room.recordID);
  room.done = true;
  for (const c of room.clients) {
    const result=role(c.roleID);
    if(room.tournament)c.send('WuLinBattleEndAwardShow',{BattleResult:winner===c.roleID?1:0,BattleRolePair:participants.map(id=>({serverId:role(id).serverID||1,uniqueId:id,roleId:id,roleName:require('./realms.cjs').roleLabel(role(id))}))});
    else if(ranked){
      const change=room.scoreChanges[c.roleID];
      c.send('BattleEndAwardShow',{SpoilShow:'{}',oldScore:change.oldScore,newScore:change.newScore,PersistWinCount:result.crossPvp.streak,oldTournamentPoint:change.oldTournamentPoint,newTournamentPoint:change.newTournamentPoint});
      c.send(require('./config/http.json').STC_UPDATE_ROLE_SCORE_NOTIFY,{RoleScore:result.crossPvp.score});
    }
    rooms.delete(c.roleID);
  }
  return true;
}
function apply(room, c, data) {return inRoom(room,()=>applyRoom(room,c,data));}
function applyRoom(room,c,data) {
  if(room.bs.over&&room.pendingAction){if(!finish(room))return false;publishAction(room,room.pendingAction);return true;}
  if (
    !current(room) ||
    String(room.bs.attacker.battleID).split('#')[0] !== String(c.roleID)
  )
    return false;
  const actor = room.bs.attacker;
  if (!actor) return false;
  if (Number(data.Action) === 1) {
    const id = Number(data.param);
    if (skillActions.validate(actor,id)) return false;
  }
  if(Number(data.Action)===6){const side=room.bs.entityAs.some(e=>String(e.battleID).split('#')[0]===String(c.roleID))?room.bs.entityAs:room.bs.entityBs;const from=room.bs.getPlayer(String(data.param)),to=room.bs.getPlayer(String(data.param1));if(from!==actor||!side.includes(to)||from.switchCD>0||to.switchCD>0||to.isDead||(to.isPartner&&to.frequency<=0))return false;}
  if (![0, 1, 3, 4, 6, 13].includes(Number(data.Action))) return false;
  if(Number(data.Action)===1&&Number(data.param)===actor.attackSkillEquipped&&!actor.isMpAvailable(Number(data.param)))data={...data,param1:0};
  runtime.action(room.bs, actor.battleID, data);
  room.step++;
  room.deadline = Date.now() + 45000;
  const battleData = {
    RoleID: String(c.roleID),
    Action: Number(data.Action),
    ParamID: String(data.param || 0),
    ParamID1: String(data.param1 || 0),
    ParamID2: String(actor.battleID),
  };
  room.history.push(battleData);
  room.records.push({ActionType:Number(data.Action),JsonData:{battleData:{...battleData,atker:String(room.bs.attacker.battleID)},round:room.bs.turn,over:room.bs.over}});
  room.pendingAction=battleData;
  if (room.bs.over&&!finish(room)) return false;
  publishAction(room,battleData);
  return true;
}
function publishAction(room,battleData){
  const localRevisions = Object.fromEntries(
    room.clients.map((c) => [c.roleID, role(c.roleID).revision]),
  );
  send(room, "ActionRes", {
    Ret: 0,
    type: room.type,
    BattleNetRound: room.step,
    JsonData: wireJSON({ localPvpBattleID:room.data.localPvpBattleID,battleData, localRevisions,...(room.expired?{tournamentExpired:true}:{}),...(room.done?{restoredVitals:Object.fromEntries(room.clients.map(c=>{const b=role(c.roleID).baseValueAy;return [c.roleID,[b[27],b[28],b[29]]]}))}:{}),battleVitals:Object.fromEntries([room.bs.entityA,room.bs.entityB].map(e=>[e.battleID,{hp:e.hp.remaining,mp:e.mp.remaining}])) }),
  });
  delete room.pendingAction;
}
function match(a, b, type=4, offline=false, options={}) {
  const scope=crossType(type)?fn=>store.withGlobal(fn):fn=>store.withServer(store.serverID(),fn);
  return scope(()=>matchRoom(a,b,type,offline,options));
}
function matchRoom(a,b,type,offline,options){
  if(Number(a.roleID)===Number(b.roleID)||busy(a.roleID)||busy(b.roleID))throw Error('角色已在对战中');
  const ratings=rankedType(type)&&!options.tournament?{[a.roleID]:crossState(a.roleID)}:null;
  if(ratings)ratings[b.roleID]=options.robot?{...ratings[a.roleID],sportsPoint:0}:crossState(b.roleID);
  const ra = role(a.roleID),
    rb = options.robot||role(b.roleID),
    seed = crypto.randomInt(1, 0x7fffffff),
    data = {
      localPvpBattleID:crypto.randomUUID(),
      localArtifactRules:require('../client/rules/shengyuan-artifacts.js').VERSION,
      AttckData: {...(options.attack||runtime.snapshot(ra)),fullBattleVitals:true},
      EnemyData: {...(options.enemy||runtime.snapshot(rb)),fullBattleVitals:true,...(offline?{auto:1}: {})},
      RandSeed: seed,
    };
  if(crossType(type))for(const [key,role]of [['AttckData',ra],['EnemyData',rb]]){
    data[key].baseValueAy=[...data[key].baseValueAy];
    data[key].baseValueAy[1]=require('./realms.cjs').roleLabel(role);
    Object.assign(data[key],require('./realms.cjs').roleInfo(role));
  }
  const room = {
    id: serial++,
    type,
    offline,
    robot:!!options.robot,
    serverID:ra.serverID||1,
    clients: offline?[a]:[a, b],
    bs: runtime.create(data.AttckData, data.EnemyData, seed,{autoEnemy:offline}),
    data,
    records:[],
    history: [],
    step: 0,
    deadline: Date.now() + 90000,
    tournament:options.tournament,
    ratings,
    binding:revisions.capture(options.robot?[ra.roleID]:[ra.roleID,rb.roleID]),
  };
  const previews=options.preview?room.clients.map(c=>{
    const rival=c===a?rb:ra;
    return {ret:0,Score:ratings[c.roleID].score,target:matchView.opponent(rival,ratings[rival.roleID],offline&&!room.robot,c.matchAttempt)};
  }):null;
  if(options.beforePublish)options.beforePublish(room);
  waiting.delete(a.roleID);waiting.delete(b.roleID);
  rooms.set(a.roleID, room);
  if(!offline)rooms.set(b.roleID, room);
  if(previews){
    room.previewUntil=Date.now()+previewFor;
    room.clients.forEach((client,i)=>client.send('ChatPKMatchRes',previews[i]));
  }else{
    if(offline||room.tournament)room.bs.start();
    publishRoom(room);
  }
  return room;
}
function publishRoom(room){
  send(room, "CreateBattleRoomNotify", {
    Ret: 0,
    type:room.type,
    JsonData: wireJSON(room.data),
  });
}
function cancelMatch(c){
  if(waiting.get(c.roleID)===c)waiting.delete(c.roleID);
  const room=rooms.get(c.roleID);
  if(!room?.previewUntil||!room.clients.includes(c))return;
  room.done=true;
  for(const client of room.clients){
    rooms.delete(client.roleID);
    if(!client.socket.destroyed)client.send('ChatPKMatchRes',{ret:1,target:{lookFace:JSON.stringify({localMatchAttempt:client.matchAttempt})}});
  }
}
function handle(c, name, p) {
  switch (name) {
    case 'StudyReq': {
      const target=require('./websocket.cjs').getClient(Number(p.dRoleId)),type=Number(p.type);
      let sameServer=false;try{sameServer=!!target&&(role(target.roleID).serverID||1)===(role(c.roleID).serverID||1);}catch{}
      if(![1,2].includes(type)||!target||!sameServer||target.roleID===c.roleID||busy(c.roleID)||busy(target.roleID)){c.send('StudyRes',{ret:1,type});return true;}
      invitations.set(target.roleID+':'+c.roleID,{source:c,target,type,expires:Date.now()+60000});
      const r=role(c.roleID);c.send('StudyRes',{ret:0,type});
      target.send('StudyNotify',{sRoleId:c.roleID,sRoleName:r.baseValueAy[1],sRoleSchool:r.baseValueAy[23],sRoleSkillLevel:Math.max(...Object.values(r.skillMap).map(s=>s[0])),sRolePowerLevel:10,type});return true;
    }
    case 'StudyAnswerReq': {
      const key=c.roleID+':'+Number(p.sRoleId),invite=invitations.get(key);invitations.delete(key);
      if(!invite||invite.expires<Date.now()||invite.type!==Number(p.type)||invite.source.socket.destroyed||busy(c.roleID)||busy(invite.source.roleID)){c.send('StudyAnswerRes',{ret:1,type:Number(p.type)});return true;}
      c.send('StudyAnswerRes',{ret:0,type:invite.type});const r=role(c.roleID);
      invite.source.send('StudyAnswerNotify',{answer:Number(p.answer),dRoleID:c.roleID,dRoleName:r.baseValueAy[1],dRoleSchool:r.baseValueAy[23],dRoleSkillLevel:Math.max(...Object.values(r.skillMap).map(s=>s[0])),type:invite.type});
      if(Number(p.answer)===0)match(invite.source,c,invite.type);return true;
    }
    case "OpenMatchInterfaceReq":
      c.send("OpenMatchInterfaceRes", {
        NowSystemTime: Math.floor(Date.now() / 1000),
        SeasonEndTime: Math.floor(Date.now() / 1000) + 86400 * 30,
      });
      return true;
    case "CloseMatchInterfaceReq":
    case "ChatPKMatchCancelReq":
      cancelMatch(c);
      return true;
    case "ChatPKMatchReq":
      if (busy(c.roleID)||waiting.get(c.roleID)===c) return true;
      const score=crossState(c.roleID).score;
      waiting.set(c.roleID, c);
      c.matchAt=Date.now();
      c.matchAttempt=Number(p.timeStamp)||0;
      c.send("AddedMatchPoolInfoNotify", { Score: score });
      {
        const other = [...waiting.values()].find(
          (x) => x.roleID !== c.roleID && !x.socket.destroyed&&!busy(x.roleID),
        );
        if (other) match(other,c,4,false,{preview:true});
      }
      return true;
    case 'ShortcutWorldMatchReq': {
      const other=waiting.get(Number(p.TargetUniqueRoleId));
      if(other&&!other.socket.destroyed&&other.roleID!==c.roleID&&!busy(c.roleID)&&!busy(other.roleID))match(other,c,4,false,{preview:true});
      return true;
    }
    case "ActionReq":
    case "WorldChatPKActionReq":
    case 'WuLinAssemblyPKActionReq':{
      // These packets cannot identify a battle and may arrive after rematching.
      c.send('ErrorNotify',{error:10016});
      return true;
    }
    default:
      return false;
  }
}
function tick() {
  try{require('./cross-pvp-settlement.cjs').recover();}catch(error){console.error('跨服录像恢复',error.message);}
  for(const [id,c]of waiting)if(Date.now()-c.matchAt>=offlineAfter&&!c.socket.destroyed&&!busy(id))try{
    const rating=require('./cross-pvp-rating.cjs');
    store.withGlobal(()=>{
      const challenger=role(id);
      if(rating.tier(rating.state(challenger).score).id>=4){
        const pool=require('./online-social.cjs').players().filter(r=>r.roleID!==id&&!waiting.has(r.roleID)&&!busy(r.roleID)&&!require('./session.cjs').online(r.roleID)&&rating.tier(rating.state(r).score).id>=4);
        if(pool.length){
          const target=pool[crypto.randomInt(pool.length)];
          match(c,{roleID:target.roleID},4,true,{preview:true});return;
        }
      }
      if(Date.now()-c.matchAt>=robotAfter){
        const robot=matchView.robot(challenger,serial);
        match(c,{roleID:robot.roleID},6,true,{robot,enemy:matchView.robotSnapshot(robot),preview:true});
      }
    });
  }catch(error){
    // One corrupt role cannot stop unrelated rooms from completing their turn.
    // Keep the saved state intact and make the affected request retry explicitly.
    waiting.delete(id);c.send('ErrorNotify',{error:10016});
    console.error('PVP matching',error.message);
  }
  for(const [key,v]of invitations)if(v.expires<Date.now()||v.source.socket.destroyed||v.target.socket.destroyed)invitations.delete(key);
  for (const room of new Set(rooms.values())){
    if(room.previewUntil){
      const disconnected=room.clients.find(c=>c.socket.destroyed);
      if(disconnected){cancelMatch(disconnected);continue;}
      if(Date.now()<room.previewUntil)continue;
      if(!current(room)){
        for(const c of room.clients)c.send('ChatPKMatchRes',{ret:1,target:{lookFace:JSON.stringify({localMatchAttempt:c.matchAttempt})}});
        continue;
      }
      delete room.previewUntil;
      room.deadline=Date.now()+90000;
      room.bs.start();
      publishRoom(room);
      continue;
    }
    if(room.bs.over&&room.pendingAction){try{inRoom(room,()=>{if(finish(room))publishAction(room,room.pendingAction);});}catch(error){console.error('PVP settlement',error.message);}continue;}
    if (current(room)&&Date.now() > room.deadline) {
      const c = room.clients.find(
        (x) => String(x.roleID) === String(room.bs.attacker.battleID).split('#')[0],
      );
      if (c)
        try {
          apply(room, c, { Action: c.socket.destroyed ? 13 : 4 });
        } catch (e) {
          console.error("PVP timeout", e.message);
        }
    }
  }
  for (const [id, c] of waiting) if (c.socket.destroyed) waiting.delete(id);
}
const timer = setInterval(tick, 1000);
timer.unref();
function disconnectRole(id){
  id=Number(id);waiting.delete(id);rankBattles.delete(id);
  for(const [key,v]of invitations)if(v.source.roleID===id||v.target.roleID===id)invitations.delete(key);
  const room=rooms.get(id);if(!room)return;
  if(room.previewUntil){cancelMatch(room.clients.find(c=>c.roleID===id));return;}
  if(!current(room))return;
  return inRoom(room,()=>{
  const actor=[...(room.bs.entityAs||[]),...(room.bs.entityBs||[]),room.bs.entityA,room.bs.entityB]
    .find(e=>e&&String(e.battleID).split('#')[0]===String(id));if(!actor)return;
  room.bs.concede(actor.battleID);room.bs.flush();
  const battleData={RoleID:String(id),Action:13,ParamID:'0',ParamID1:'0',ParamID2:String(actor.battleID)};
  room.records.push({ActionType:13,JsonData:{battleData:{...battleData,atker:String(room.bs.attacker.battleID)},round:room.bs.turn,over:true}});
  room.step++;room.pendingAction=battleData;if(!finish(room))return;
  publishAction(room,battleData);
  });
}
function expireTournament(roomID){
  const room=[...rooms.values()].find(r=>r.id===roomID&&r.tournament&&!r.done);if(!room)return;
  return inRoom(room,()=>{
  if(!current(room))return;
  const actor=room.bs.attacker;room.bs.escape(actor.battleID);room.bs.flush();room.expired=true;room.bs.over=true;room.bs.finTarget=0;
  const battleData={RoleID:String(actor.battleID).split('#')[0],Action:0,ParamID:'0',ParamID1:'0',ParamID2:String(actor.battleID)};
  room.step++;room.records.push({ActionType:0,JsonData:{battleData:{...battleData,atker:String(room.bs.attacker.battleID)},round:room.bs.turn,over:true}});
  room.pendingAction=battleData;if(!finish(room))return;
  publishAction(room,battleData);
  });
}
module.exports = { rpc, handle, card, waiting, rooms, disconnectRole, match, expireTournament, tick };

