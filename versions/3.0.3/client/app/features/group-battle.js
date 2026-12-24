import { setGroupResult } from "./group-result.js";
import { installGroupDialogue } from "./group-dialogue.js";
import { installGroupReady } from "./group-ready.js";
import { adaptGroupCast } from "./group-cast-animation.js";
import { applyBattleVitals } from "./battle-vitals.js";
import { rejectGroupRevision } from "../core/battle-revisions.js";
import { registerBattleEnvelope } from "../core/battle-envelopes.js";

export function installGroupBattle(context) {
    const { req, S, rpc, TeamLvFightModel, BattleMgr, CopyFightModel } =
      context;
    installGroupReady(context);
    const bindDialogue=installGroupDialogue(context);
    registerBattleEnvelope(context,'group',meta=>S.group?.id===meta.id&&!S.group.invalidated&&!S.conflict);
    const panel = req("MPBattleUIBase").MPBattleUIBase.prototype,
      loadPanel = panel.onLoad,
      destroyPanel = panel.onDestroy,
      animation = req("BattlePlayMgr").BattlePlayMgr;
    const panelDelay=panel.delay;
    panel.delay=function(seconds){
      if(S.group&&this.localAnimationController?.callbacks)
        return this.localAnimationController.delayCall(seconds);
      return panelDelay.call(this,seconds);
    };
    panel.onLoad = function () {
      loadPanel.call(this);
      this.localAnimationController = animation.juggler;
      bindDialogue(this);
    };
    // RTMPBattleUI floors its local counter every frame. Use the same rounding
    // as the server refresh and avoid a dependency on the handset's wall clock.
    const realtime=req('RTMPBattleUI').RTMPBattleUI.prototype,update=realtime.update;
    realtime.update=function(dt){
      update.call(this,dt);
      if(S.group?.mgr.battleUI===this&&this.mediator.countDownTxt.node.active){
        this.mediator.countDownTxt.string=String(Math.ceil(this._cd));
        if(this._cd<=0)S.group.onCountdownEnd?.();
      }
    };
    req('MpActor').MpActor.prototype.showPartnerIcon=function(){
      const friend=req('CFMgr').getItem(this.partnerId,'Friend');if(!friend)return;
      this.partnerIconNode.active=true;
      const icon=this.partnerIcon,bundles=req('BundleMgr').default;
      const married=friend.type===1?req('CFMgr').getItem(friend.content,'propose'):null;
      const path=friend.type===1?(married?'npcs/'+married.married_model:''):'ui/FriendNpc/'+friend.content;
      if(path)(friend.type===1?bundles.constCBd:bundles.commonRes).load(path,cc.SpriteFrame,(error,frame)=>{
        if(error||!cc.isValid(icon,true))return;
        frame.addRef();this.paths[icon.uuid]?.decRef();icon.getComponent(cc.Sprite).spriteFrame=frame;this.paths[icon.uuid]=frame;
      });
    };
    panel.onDestroy = function () {
      // Cocos defers destruction. A replacement panel can already have loaded
      // its controller when the old panel's onDestroy callback finally runs.
      const current = animation.juggler;
      animation.juggler = this.localAnimationController;
      try {
        destroyPanel.call(this);
      } finally {
        if (current !== this.localAnimationController)
          animation.juggler = current;
        this.localAnimationController = null;
      }
    };
    // Summoning changes the roster inside the same arena. The conversion cover
    // belongs to a formation/map transition (for example the Shadow Valley).
    const cover = req("TransitionCover").default.prototype;
    for (const method of ["showStart", "end"]) {
      const original = cover[method];
      cover[method] = function (...args) {
        if (S.group?.rosterRefresh) {
          this.node.opacity = 0;
          return Promise.resolve();
        }
        return original.apply(this, args);
      };
    }
    const factory = req("ActionFactory").ActionFactory,
      createAction = factory.createAction;
    factory.createAction = function (item, panel) {
      const actor = S.group && item[0] === 1 ? panel.actorDic[item[3]] : null,
        descriptor =
          actor && Object.getOwnPropertyDescriptor(actor, "floatLabel");
      // The constructor restores the cast's starting snapshot. This is not a
      // healing event, including when a derived attack was recorded first.
      if (actor) actor.floatLabel = function () {};
      try {
        const action=buildAction.call(this,item,panel);
        if(S.group){
          // Original single-target actions temporarily set speed=2, then 1.
          // The room's selected speed must also govern their pending callbacks.
          const controller=panel.localAnimationController||animation.juggler;
          const sync=()=>{if(S.group&&controller?.anims)controller.speed=S.group.speed||1;};
          sync();
          const dispose=action.dispose;
          if(dispose)action.dispose=function(){try{return dispose.apply(this,arguments);}finally{sync();}};
        }
        return action;
      } finally {
        if (actor) restoreFloat(actor, descriptor);
      }
    };
    function buildAction(item, panel) {
      if (S.group && item[0] === 6 && item[5]?.silent)
        return {
          play() {
            const actor = panel.actorDic[item[3]],
              descriptor = Object.getOwnPropertyDescriptor(actor, "floatLabel");
            actor.floatLabel = function () {};
            try {
              actor.updateStatus(...item[4]);
            } finally {
              restoreFloat(actor, descriptor);
            }
            return Promise.resolve();
          },
        };
      if (!S.group || item[0] !== 1) return createAction.call(this, item, panel);
      const meta = item[4][2];
      // One clip for independently calculated cuts, even on a first-cut kill.
      // Ordinary repeated attacks still take one full motion per record.
      const type = meta.separateCuts ? "MultiMeleeAction"
        : meta.segments ? "STargetAtkAction" : meta.areaSequence ? "AOEActionBase" : null;
      const action = type
        ? new (req(type)[type])(item, panel.actorDic, panel)
        : createAction.call(this, item, panel);
      adaptGroupCast(action, item, req);
      if (meta.hitSequence) {
        let index = 0;
        const hit = function () {
          const row = this.targets[index++];
          if (!row) return Promise.resolve();
          this.reaction4Target(row, 0, 1);
          return this.delay(0.5);
        };
        action.updateStatusAfterHit = hit;
        action.updateStatusAfterHit2 = hit;
      }
      return action;
    }
    const single = req("STargetAtkAction").STargetAtkAction.prototype,
      tackleHit = single.tackleHit;
    single.tackleHit = function (target) {
      if (S.group) {
        this.performer.node.targetOff(this);
        this.hitSegIndex = 0;
      }
      return tackleHit.call(this, target);
    };
    const attacks = req("AtkActionBase").AtkActionBase.prototype,
      react = attacks.reaction4Target;
    attacks.reaction4Target = function (row, ...args) {
      if (!S.group || !(row[7] > 0)) return react.call(this, row, ...args);
      const target = this.actorDic[row[0]],
        float = target.floatLabel,
        descriptor = Object.getOwnPropertyDescriptor(target, "floatLabel");
      target.floatLabel = function (text, ...rest) {
        // Damage rows can reconcile an older parent-cast snapshot after a
        // derived attack. This correction is not a healing event.
        if (/^\+\d/.test(String(text))) return;
        return float.call(this, text, ...rest);
      };
      try {
        return react.call(this, row, ...args);
      } finally {
        restoreFloat(target, descriptor);
      }
    };
    function restoreFloat(actor, descriptor) {
      if (descriptor) Object.defineProperty(actor, "floatLabel", descriptor);
      else delete actor.floatLabel;
    }
    const portrait = req("MpPlayerInfo").MpPlayerInfo.prototype,
      setPlayer = portrait.setPlayer,
      setStatus = portrait.setStatus;
    portrait.setStatus = function (...args) {
      const snapshot=S.group?.inspections?.get(args[6]);
      this.localInspectionAppearance=snapshot?.panelAppearance;
      if(snapshot)args.splice(1,5,snapshot.hp,snapshot.hplmt,snapshot.maxhp,snapshot.mp,snapshot.maxmp);
      this.content.removeAllChildren();
      this.healthLabel.string = "生命";
      this.nlLabel.string = "内力";
      setStatus.apply(this, args);
      if(snapshot?.maxhp>0){
        const percent=Math.floor(100*snapshot.hp/snapshot.maxhp);
        this.healthLabel.string=this.healthLabel.string.replace(/\(\d+%\)$/, '('+percent+'%)');
      }
      const cf = req("CFMgr"),
        lang = req("LangMgr");
      // These state types are omitted by the old inspection renderer, although
      // they affect multiplayer NPCs. Keep the original rows and scrolling UI.
      for (const [id, count, rounds] of args[6].se) {
        const buff = cf.getItem(id, "buff");
        if (!buff || ![169, 310, 311].includes(buff.Effect) || count <= 0)
          continue;
        const row = cc.instantiate(this.itemNode),
          label = row.getChildByName("item").getComponent(cc.Label);
        label.node.color = cc
          .color()
          .fromHEX(buff.Type === 1 ? "#FF0000" : "#24FF00");
        label.string =
          "【" +
          lang.getText(buff.Name) +
          (buff.round >= 9999 ? "" : (rounds ?? "")) +
          "】" +
          (buff.diejia ? "*" + count : "");
        this.content.addChild(row);
      }
      this.content.getComponent(cc.Layout)?.updateLayout();
      this.content.parent.parent.getComponent(cc.ScrollView)?.scrollToTop(0);
    };
    portrait.setPlayer = function (info) {
      const actor = Object.values(S.group?.mgr?.battleUI?.actorDic || {}).find(
        (actor) => actor.playerInfo === info,
      );
      if (!actor) return setPlayer.call(this, info);
      this.playerInfo = info;
      const appearance = this.localInspectionAppearance || info;
      req("BundleMgr").default.prefabs.load(
        "home/RoleDressUI",
        cc.Prefab,
        (error, prefab) => {
          if (error || !cc.isValid(this.node, true)) return;
          const node = cc.instantiate(prefab),
            own = node.getComponent("RoleDressUI");
          if (own) {
            own.enabled = false;
            own.destroy();
          }
          node.setScale(0.6, 0.6);
          node.setPosition(-100, -80);
          this.figureContainer.addChild(node);
          node.addComponent("CheckOtherDressUI").setDressData(appearance);
        },
      );
    };
    TeamLvFightModel.reqBattle = function(npcID){
      if(S.groupStarting||S.group||BattleMgr.inBattle)return;
      req('Net').Net.sendMsg('ChallengeNpcReq',{npcId:npcID});
    };
    const normalManager=req('NormalMPBattleMgr').NormalMPBattleMgr.prototype;
    normalManager.startBattle=function(npcID){startGroupBattle(npcID,this);};
    const startGroupBattle = async function (npcID, normalSource=null, towerFloor=0, towerMode=false, battleID) {
      if (S.groupStarting || S.group || BattleMgr.inBattle) return;
      // Team managers can bypass BattleMgr.setMgr. Retire pending result
      // callbacks from other modes before opening this new group instance.
      req('MessageCenter').MessageCenter.dispatch('localGroupBattleStart');
      S.groupStarting = true;
      BattleMgr.inBattle = true;
      let mgr, group;
      try {
        const towerBattle=!!towerMode||Number(towerFloor)>0;
        const room = await rpc(towerBattle?'enterTowerGroupBattle':normalSource?'enterMulitiNpcBattle':"localGroupBegin", {
          npcID,...(battleID?{localGroupBattleID:battleID}:{}),...(Number(towerFloor)>0?{lv:Number(towerFloor)}:{})
        });
        if(normalSource?.valid===false)return;
        if(towerBattle&&room.muscle!==undefined){const tower=req('TowerModel').TowerModel;tower.curStrengthNum=room.muscle;tower.muscleTime=room.muscleTime+Date.now()-room.serverTime;}
        if (room.battleData.gameOver&&!towerBattle) {
          BattleMgr.inBattle = false;
          return req("Alert").default.show("该首领已被队伍击败");
        }
        const messages=req('MessageCenter').MessageCenter, listen=messages.on,
          httpKeys=req('HttpConst').HttpConst;
        // These native listeners are broadcast by method name. Bind them to
        // this battle as well so a late successful reply cannot update a new UI.
        messages.on=function(key,callback,owner){
          if([httpKeys.GET_TEAM_ULTSKILLS,httpKeys.GET_TEAM_FIGHTER_INFO].includes(key)){
            const original=callback;
            callback=function(name,data){
              if(!group||group.invalidated||S.group!==group||data?.localGroupBattleID!==group.id)return;
              if(key===httpKeys.GET_TEAM_ULTSKILLS&&(mgr.battleUI?.isPause||mgr.battleUI?.isPlaying||
                 group.switchPlaying||!canChoose()||
                 !group.skillRequest||data.localGroupSelection!==group.skillRequest||
                 data.stage!==group.stage||data.round!==group.last.round))return;
              if(key===httpKeys.GET_TEAM_FIGHTER_INFO&&data.eRet===1&&data.info)group.inspections.set(data.info,data);
              return original.call(this,name,data);
            };
          }
          return listen.call(this,key,callback,owner);
        };
        try{mgr = new (req("GroupMPBtMgr").GroupMPBtMgr)();}
        finally{messages.on=listen;}
        group = (S.group = {
          mgr,
          id:room.localGroupBattleID,
          npcID,
          roomID:room.roomID,
          training:!!room.training,
          normalNPC:!!room.normalNPC,
          towerBattle:!!room.towerBattle,
          inspections:new WeakMap(),
          seq: room.actionSeq || 0,
          after: room.battleData.seq,
          stage: room.battleData.stage,
          busy: false,
          last: room.battleData,
        });
        const groupRPC=(method,p={},options)=>rpc(method,{...p,npcID,roomID:group.roomID,localGroupBattleID:group.id},options);
        const rejected=error=>rejectGroupRevision(context,group,error);
        if(normalSource&&towerBattle){
          normalSource.localTowerGroup=group;
          // Keep LangHMode and LangHMpMgr alive until their original result callback
          // resolves the pending startLangHFight promise and sends TowerBattleResult.
          mgr.parent=BattleMgr;BattleMgr.mgr=mgr;
        }else if(normalSource)BattleMgr.setMgr(mgr);
        else {TeamLvFightModel.mgr = mgr;mgr.parent = TeamLvFightModel;}
        mgr.roomID = room.roomID;
        mgr.state.mainNpc = mgr.state.NpcId = npcID;
        mgr.fightEndCb = function (result) {
          if (group.invalidated || group.escaped || !result?.win) return;
          const elite = req("CFMgr").getItem(result.npcID, "elite_npc");
          if (elite?.endTask) {
            const tasks = req("TaskSystemMgr").default,
              task = tasks.judgeNoNpcTask(elite.endTask);
            if (task.npcState === 2) tasks.reqTaskCheckUI(task);
          }
        };
        let selection=0;
        const closeChoices = () => {
          group.skillRequest=null;
          if(S.group!==group)return;
          const panel=mgr.battleUI,scene=cc.director.getScene();
          for(const type of ['UltSkSelectionPane','ItemSelectView','QuickUseView']){
            for(const view of scene?.getComponentsInChildren?.(type)||[]){
              if(!cc.isValid(view.node,true)||!view.node.activeInHierarchy)continue;
              if(type==='UltSkSelectionPane')view.callback=null;
              else view.node.targetOff(panel);
              req('PopUpMgr').PopUpMgr.removePopUp(view.node);
            }
          }
          if(panel?.mediator?.mask)panel.mediator.mask.active=false;
          if(panel?.gridLayer)panel.gridLayer.active=false;
          if(panel?.touchLayer)panel.touchLayer.active=true;
        };
        const playbackBusy = () => mgr.battleUI?.isPlaying || mgr.battleUI?.isPause || group.switchPlaying;
        const nowMs=()=>globalThis.performance?.now()??Date.now();
        const elapsed=()=>group.countdown?.deadline>0&&nowMs()>=group.countdown.end;
        const canChoose=()=>group.last.canAct?.includes(String(S.roleID))&&!elapsed();
        group.onCountdownEnd=()=>{
          // Only the server submits a missing attack. Stop accepting input
          // while the report is in transit, even between periodic polls.
          if(!elapsed()||group.expiredDeadline===group.countdown.deadline)return;
          group.expiredDeadline=group.countdown.deadline;
          closeChoices();
          uiDisable();
          group.pollNow?.();
        };
        const syncCountdown = data => {
          if(!data.roundPreparing){group.countdown=null;return;}
          const end=nowMs()+data.roundRemainingMs;
          const prior=group.countdown;
          group.countdown={deadline:data.roundDeadline,end:data.roundDeadline&&prior?.deadline===data.roundDeadline
            ?Math.min(prior.end,end):end};
        };
        const controls = () => {
          if(group.invalidated||S.group!==group)return;
          const ui = mgr.btUI?.getComponent("MPUIMediator");
          if (!ui || !group.last || playbackBusy()) return;
          const panel=mgr.battleUI;
          if(group.last.itemLimits)panel.commonNItemLimitDic={...group.last.itemLimits};
          // The original palace also serves elite. Suppress the signal only
          // in hell, through the native inventory and quick-use filters.
          if(S.shengyuanHell && group.last.formationId===1104)panel.commonNItemLimitDic[8067]=0;
          const own=panel.actorDic[String(S.roleID)];
          const skills=group.last.playerSkills?.[String(S.roleID)];
          if(own)own.em=skills?.emotion||0;
          // The panel's turn is the last animation, even across reconnects.
          // Anchor the native picker to the remaining public cooldowns now.
          if(skills?.itemCds)panel.itemID2R=Object.fromEntries(
            Object.entries(skills.itemCds).map(([key,cd])=>[key,{r:panel.turn,cd}]));
          for(const [id,actor]of Object.entries(panel.actorDic))actor.showReady(!!group.last.roundPreparing&&group.last.readyActors?.includes(id));
          ui.countDownTxt.node.active=!!group.last.roundPreparing;
          if(group.last.roundPreparing){
            panel._cd=Math.max(0,(group.countdown.end-nowMs())/1000);
            ui.countDownTxt.string=String(Math.ceil(panel._cd));
          }
          syncSpeed(group.last);
          if(!group.normalNPC)ui.removeDisabledBtn(5);
          ui.setRound(group.last.round);
          const sequence = group.last.arr?.sq || [];
          for (const [id, actor] of Object.entries(mgr.battleUI.actorDic)) {
            const index = sequence.indexOf(id);
            actor.setSign(index < 0 ? "" : String(index + 1));
            const states = group.last.buffStates?.[id];
            if (states) {
              const expected = states.flatMap((s) =>
                Array(s.ovrlp || 1).fill(s.id),
              );
              const actual = actor.effectDic?.[0] || [];
              if (
                JSON.stringify(actual.slice().sort()) !==
                JSON.stringify(expected.slice().sort())
              ) {
                for (const effect of actual.slice())
                  actor.removeEffect(effect, 0);
                for (const effect of expected) actor.addEffect(effect, 0);
              }
              actor.localBuffStates = states;
            }
            const active = group.last.playerSkills?.[id]?.summomState?.[id];
            const companion = Object.values(mgr.battleUI.actorDic).find(
              (other) => other.id.startsWith(id + "#"),
            );
            if (active !== undefined && companion)
              companion.node.active = active === 1;
          }
          ui.enableBtns(
            canChoose() && !group.last.gameOver &&
              !group.last.pendingTransition,
          );
          if(group.last.playerSkills?.[String(S.roleID)]?.partnerLocked)
            ui.disabledBtnOne(9,false,true);
        };
        const speedFields=['leaderID','speed','maxSpeed','monthCardEndTimes'];
        const syncSpeed = data => {
          // An older poll can still carry unseen actions. Retain those actions
          // but do not rewind a more recent speed acknowledgement.
          if(group.speedAck&&data.seq<group.speedAck.seq){
            for(const key of speedFields)data[key]=group.speedAck[key];
          }else group.speedAck=null;
          const speed=Number(data.speed)||1;
          group.speed=speed;
          group.maxSpeed=data.maxSpeed;
          if(data.monthCardEndTimes)req('RoleBaseInfo').RoleBaseInfo.setVipTime(data.monthCardEndTimes[String(S.roleID)]||0);
          const controller=mgr.battleUI?.localAnimationController;
          if(controller&&Array.isArray(controller.anims))controller.speed=speed;
          if(group.speedButton&&cc.isValid(group.speedButton,true)){
            const button=group.speedButton.getComponent(cc.Button);
            button.interactable=Number(data.leaderID)===Number(S.roleID);
            const sprite=button.target?.getComponent(cc.Sprite);
            if(sprite&&group.speedFrames?.[speed-1])sprite.spriteFrame=group.speedFrames[speed-1];
          }
        };
        function syncTower(data){
          if(!towerBattle)return;
          if(data.reviveCost!==undefined)mgr.state.reviveCost=data.reviveCost;
          if(!data.towerItems)return;
          const tower=req('TowerModel').TowerModel;
          for(const [id,count] of Object.entries(data.towerItems))
            if(tower.getTowerItemNum(id)!==count)tower.setItem(id,count);
        }
        const apply = async (data, scene) => {
          if (!mgr.valid || S.group !== group) return;
          if (data.seq < group.after || (data.seq === group.playedSeq && data.arr.dArr.length)) return;
          if (!towerBattle && data.escaped?.includes(String(S.roleID))) {
            syncResultVitals(data);
            group.escaped = true;
            group.last = data;
            mgr.state.winID = 1;
            mgr.state.gameOver = false;
            mgr.dispose();
            mgr.fightEndCb?.({ win: false, escaped: true, npcID });
            return;
          }
          // Another party member can confirm a move while the skill picker
          // is open. An empty readiness update is not a completed round.
          const readyOnly = data !== room.battleData && !scene && data.roundPreparing &&
            !data.gameOver && !data.pendingTransition && !data.arr.dArr.length &&
            data.round === group.last.round && data.stage === group.stage&&!group.last.preparing;
          if(data.stage!==group.stage||data.round!==group.last.round||data.gameOver||data.pendingTransition){
            closeChoices();
          }
          mgr.playerSkills = data.playerSkills || {};
          if (scene && data.stage !== group.stage) {
            group.rosterRefresh = scene.formationId === group.last.formationId;
            try {
              await mgr.initNextBattle(scene.formationId, scene.objMap);
            } finally {
              group.rosterRefresh = false;
            }
            if(group.invalidated||S.group!==group||!mgr.valid)return;
            group.stage = data.stage;
            group.bindCompletion?.();
            group.speedButton=null;
            group.installSpeedButton?.();
            mgr.btUI.getComponent("MPUIMediator").setRoomId(room.roomID);
          }
          group.last = data;
          group.after = data.seq;
          syncCountdown(data);
          // Opening actions and new stages can start playing before the
          // controls (including the speed button prefab) are ready.
          syncSpeed(data);
          syncTower(data);
          if(normalSource)normalSource.state=mgr.state;
          CopyFightModel.setHurtData(data.stats || {});
          const localVitals=data.arr?.estats?.[String(S.roleID)],
            playback=data.gameOver&&data.canRevive&&localVitals&&localVitals[0]<=0
              ? {...data,gameOver:false}
              : data;
          if (!readyOnly) playRound(playback);
          if (!data.arr.dArr.length) controls();
          return true;
        };
        function syncResultVitals(data) {
          const row = data.roleArr?.find(row => Number(row[0]) === Number(S.roleID));
          if (row) applyBattleVitals(req, {hp:row[1], mp:row[2], hplimit:row[3]});
        }
        function playRound(data) {
          if (data.arr.dArr.length) group.playedSeq = data.seq;
          if (data.gameOver && !data.canRevive) syncResultVitals(data);
          return mgr.playWithData(data);
        }
        mgr.ultClick=async function(id){
          if(!mgr.valid||S.group!==group||playbackBusy()||group.skillRequest||!canChoose())return;
          closeChoices();
          const request=group.skillRequest=++selection;
          try{return await groupRPC('getTeamSkill',{battleID:id||String(S.roleID),localGroupSelection:request});}
          catch(error){if(!rejected(error))req('Alert').default.show(error.message);}
          finally{if(group.skillRequest===request)group.skillRequest=null;}
        };
        mgr.getPlayerInfo=async function(id){
          if(!mgr.valid||S.group!==group)return;
          try{return await groupRPC('getTeamFighterInfo',{battleID:id});}
          catch(error){if(!rejected(error))req('Alert').default.show(error.message);}
        };
        // The original response listeners still render skills and fighter data.
        mgr.listen4Action = async function (input) {
          if(group.invalidated||S.group!==group||!mgr.valid||playbackBusy())return;
          if (input.action === 8) {
            // The original RTMP panel sends 8 on completion, including an
            // empty opening. Piggyback this acknowledgement on the room poll.
            group.completedRound=group.last.round;
            group.completedStage=group.stage;
            syncCountdown(group.last);
            controls();
            if(group.last.roundPreparing&&!group.last.roundDeadline)group.pollNow?.();
            return;
          }
          closeChoices();
          if (group.actionPending) return;
          const action = { 0: 5, 1: 1, 2: 2, 3: 3, 6: 1, 7: 7, 10: 10, 22: 22 }[
            input.action
          ];
          if (!action) {
            req("Alert").default.show("群战操作无效，请重新选择");
            controls();
            return;
          }
          // An idle state poll must not swallow a player's click.
          const round=group.last.round,stage=group.stage;
          group.actionPending = true;
          try {
            await group.pollPromise;
            if (!mgr.valid || S.group !== group || playbackBusy())
              return;
            if (group.stage!==stage||group.last.round!==round||!canChoose()) return;
            group.busy = true;
            const result = group.normalNPC && !group.towerBattle
              ? await groupRPC('beginMultiPVEBattle',{action:input.action,battleID:input.param2,attackID:input.param3,paramID:input.param1,seq:++group.seq,after:group.after})
              : await groupRPC('localGroupAction',{seq:++group.seq,after:group.after,round,stage,action,itemID:input.action===2?input.param1:0,position:input.action===10?input.param2:'',useMp:input.action===1?input.param1:0,targetID:input.param2,skillID:input.action===6?input.param1:0});
            // If playback started during the request, the next poll retrieves
            // these committed actions from the same group.after cursor.
            if (playbackBusy()) return;
            if (!await apply(result.battleData)) return;
            if(group.invalidated||S.group!==group)return;
            if(input.action!==22)uiDisable();
          } catch (e) {
            if(rejected(e))return;
            req("Alert").default.show(e.message);
            controls();
          } finally {
            group.busy = false;
            group.actionPending = false;
          }
        };
        function uiDisable(){mgr.btUI?.getComponent('MPUIMediator')?.enableBtns(false);}
        const dispose = mgr.dispose;
        mgr.dispose = function () {
          closeChoices();
          clearInterval(group.timer);
          if(group.training&&!group.invalidated)S.closeDummyRoom?.(groupRPC).catch(error=>{if(!rejected(error))console.warn(error.message);});
          if (S.group === group&&!group.towerBattle&&!group.settling) S.group = null;
          return dispose.call(this);
        };
        mgr.processEnd = function () {if(!group.invalidated&&S.group===group)S.group=null;};
        mgr.tackleResult = async function (result) {
          // A delayed animation completion must not turn an escape into a kill.
          if (group.invalidated || group.escaped) return null;
          result.win = !!group.last.gameOver && group.last.winID === 2;
          if(result.win&&!group.training){
            try{group.rewards=await groupRPC('localGroupReward');}
            catch(error){if(!rejected(error))req('Alert').default.show(error.message);return null;}
            if(group.invalidated||S.group!==group)return null;
          }
          req("SoundMgr").SoundMgr.resumeLastMusic();
          result.mainNpc = npcID;
          const displayNpcID = group.last.displayNpcID || npcID;
          result.displayNpcID = displayNpcID;
          result.npcID = displayNpcID;
          result.players = Object.fromEntries(
            Object.entries(result.players || {}).filter(
              ([id]) => !id.includes("#"),
            ),
          );
          req("MessageCenter").MessageCenter.dispatch(
            req("EvName").EvName.MUlTIPLE_BATTLE_FINISH,
          );
          // The server commits rewards before the original result UI displays
          // them. These rows are display data; absolute inventory notes own stock.
          CopyFightModel.rewardItem = [];
          CopyFightModel.rollRewardItem = {};
          CopyFightModel.otherRewardItem = null;
          CopyFightModel.rewardState = 1;
          const elite=req("CFMgr").getItem(npcID,"elite_npc");
          if(elite)result.isSingle=Number(elite.alone)===1;
          const roll = Math.floor(Number(elite?.roll || 0));
          result.roll = roll;
          result.formationId = group.last.formationId;
          const path = result.isSingle ? "normalBattle" : result.win
              ? roll
                ? "jingyingBattleWin"
                : "diyuBattleWin"
              : "jingyingBattleLose",
            name = result.isSingle ? "BattleResultMediator" : result.win
              ? roll
                ? "BossSelfResultUI"
                : "TeamCopyResultUI"
              : "BossResultFailUI";
          return new Promise((resolve, reject) => {
            req("BundleMgr").default.prefabs.load(
              "BattleResultUI/" + path,
              cc.Prefab,
              (error, prefab) => {
                if(group.invalidated||(!group.training&&S.group!==group)){resolve(null);return;}
                if (error) {
                  document.getElementById("status").textContent =
                    "结算界面加载失败：" + error.message;
                  reject(error);
                  return;
                }
                const node = cc.instantiate(prefab);
                req("PopUpMgr").PopUpMgr.addPopUp(
                  node,
                  req("LayerMgr").LayerMgr.popUpLayer,
                );
                const panel = node.getComponent(name);
                setGroupResult(panel, result, req, group.rewards, CopyFightModel);
                panel.resolve = () =>
                  mgr.fightEndCb?.({ win: result.win, npcID });
                resolve(node);
              },
            );
          });
        };
        if(normalSource){
          mgr.getPanelScript=normalSource.getPanelScript.bind(normalSource);
          mgr.tackleResult=async function(result){
            if(group.invalidated)return Promise.resolve(null);
            result.win=!!group.last.gameOver&&group.last.winID===2;
            if(!towerBattle){
              try{group.rewards=await groupRPC('mulitiNpcBattleResult');}
              catch(error){if(!rejected(error))req('Alert').default.show(error.message);return null;}
              if(group.invalidated||S.group!==group)return null;
            }
            normalSource.state=mgr.state;
            const node=await normalSource.tackleResult(result);
            if(group.invalidated||S.group!==group){if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);return null;}
            const panel=node?.getComponent('BattleResultMediator');
            if(panel?.resolve){const resolve=panel.resolve;panel.resolve=function(...args){if(!group.invalidated)return resolve.apply(this,args);};}
            return node;
          };
          if(towerBattle)mgr.processEnd=function(...args){if(!group.invalidated&&S.group===group)return normalSource.processEnd(...args);};
          else mgr.processEnd=function(result,node){
            if(group.invalidated||S.group!==group||!node)return;
            const data=group.rewards;
            node.getComponent('BattleResultMediator').setRewards({pass:1,rewards:data.rewardArray,equips:data.equipObj,materias:data.gemId});
            if(S.group===group)S.group=null;
          };
        }
        const complete=mgr.onComplete;
        mgr.onComplete=function(...args){
          if(group.invalidated||group.completing||S.group!==group)return;
          group.completing=true;
          group.settling=!group.training;
          return complete.apply(this,args);
        };
        await mgr.initBattlePanel(room.formationId, room);
        if(group.invalidated||S.group!==group)return;
        if(towerBattle){
          // The group manager uses RTMPBattleUI. Reuse the tower's two
          // original pickers so they include temporary items in this room.
          const towerPanel=req("TowerMPBattleUI").TowerMPBattleUI.prototype;
          mgr.battleUI.createItemList=towerPanel.createItemList;
          mgr.battleUI.getQuickItemList=towerPanel.getQuickItemList;
        }
        if(normalSource&&towerBattle){
          normalSource.btUI=mgr.btUI;normalSource.battleUI=mgr.battleUI;normalSource.state=mgr.state;
          const emit=mgr.btUI.emit;
          mgr.btUI.emit=function(event,...args){
            if(event===req('EvName').EvName.BUY_REVIVE){
              if(group.revivePromptOpen)return;
              group.revivePromptOpen=true;
            }
            return emit.call(this,event,...args);
          };
          normalSource.postProcess(mgr.btUI);
          const play=normalSource.playWithData;
          normalSource.playWithData=function(data){
            if(group.invalidated||S.group!==group||!mgr.valid)return;
            if(data?.battleData){
              group.revivePromptOpen=false;
              const state = data.battleData;
              // A room poll can receive the committed revive before its RPC
              // returns. Declining revival ends the fight at the same sequence.
              if (state.seq < group.after || (state.arr?.dArr?.length &&
                  (state.seq === group.after || playbackBusy()))) return;
              group.last=state;group.after=state.seq;
              syncTower(state);
              this.state=mgr.state;
              const localVitals=state.arr?.estats?.[String(S.roleID)],
                playback=state.gameOver&&state.canRevive&&localVitals&&localVitals[0]<=0
                  ? {...state,gameOver:false}
                  : state;
              const result=playRound(playback);
              if(!state.arr?.dArr?.length)controls();
              return result;
            }
            return play.call(this,data);
          };
        }
        const bindCompletion = () => {
          const panel = mgr.battleUI, original = panel.allItemPlayComplete;
          if (panel.localGroupComplete) return;
          panel.localGroupComplete = true;
          const switchActors=panel.playSommomItems;
          panel.playSommomItems=async function(items){
            // A poll can contain a switch followed by the entire round.
            // The native switch-only path never calls allItemPlayComplete.
            if(items.some(item=>item[0]!==11)||this.pData.entrants?.length||group.last.pendingTransition||group.last.gameOver){
              this.rDataList.push(this.pData);
              if(!this.isPlaying)this.startPlay();
              return;
            }
            group.switchPlaying=true;
            try{await switchActors.call(this,items);}
            finally{
              group.switchPlaying=false;
              if(mgr.battleUI===this&&mgr.valid)controls();
            }
          };
          panel.allItemPlayComplete = function (...args) {
            if (group.invalidated || S.group !== group || mgr.battleUI !== this) return;
            // sRoundComplete can enable input and signal completion while the
            // dialogue is open. ReadText/checkPlayComplete signal again on exit.
            if (this.isPause) {
              if (this.aiContent?.dialogetype == 2 && this.txtArr?.length === 0) {
                // No speaker from this script is present in the current roster.
                this.ReadText(this.curBubbleIndex);
              } else {
                uiDisable();
              }
              return;
            }
            const result = original.apply(this, args);
            if (!group.last.gameOver) controls();
            return result;
          };
        };
        bindCompletion();group.bindCompletion=bindCompletion;
        mgr.btUI.getComponent("MPUIMediator").setRoomId(room.roomID);
        const installSpeedButton=()=>{
          const ui=mgr.btUI?.getComponent('MPUIMediator');if(!ui)return;
          req('BundleMgr').default.prefabs.load('battle/BattleDisplayPanel',cc.Prefab,(error,prefab)=>{
            if(error||S.group!==group||!cc.isValid(ui.node,true))return;
            const template=prefab.data.getComponent('BattlePlayerPanel');if(!template?.speedBtn)return;
            const button=cc.instantiate(template.speedBtn.node);button.name='LocalGroupSpeed';button.active=true;
            for(const widget of button.getComponentsInChildren(cc.Widget))widget.enabled=false;
            ui.statBtn.node.parent.addChild(button);
            button.setPosition(ui.statBtn.node.x,ui.statBtn.node.y-ui.statBtn.node.height*(1-ui.statBtn.node.anchorY)-button.height*button.anchorY-16);
            button.getComponent(cc.Button).clickEvents=[];
            group.speedFrames=template.speedBgs;
            button.on('click',async()=>{
              if(group.invalidated||S.group!==group||group.speedPending||Number(group.last.leaderID)!==Number(S.roleID))return;
              group.speedPending=true;
              try{
                const {battleData}=await groupRPC('localGroupSpeed',{speed:group.speed%group.maxSpeed+1,after:group.after});
                if(group.invalidated||S.group!==group||battleData.seq<group.after)return;
                // Do not consume the round sequence here. The next poll must
                // still deliver any actions committed alongside this setting.
                group.speedAck={seq:battleData.seq};
                for(const key of speedFields)group.speedAck[key]=group.last[key]=battleData[key];
                syncSpeed(group.last);
              }catch(e){if(!rejected(e))req('Alert').default.show(e.message);}
              finally{group.speedPending=false;}
            });
            group.speedButton=button;
            syncSpeed(group.last);
          });
        };
        group.installSpeedButton=installSpeedButton;installSpeedButton();
        await apply(room.battleData);
        const poll = async () => {
          group.busy = true;
          try {
            if (group.last.pendingTransition) {
              const next = await groupRPC("localGroupAdvance",{stage:group.stage,after:group.after});
              if (playbackBusy()) return;
              await apply(next.battleData, next);
            } else {
              const data = await groupRPC(
                "localGroupState",
                {
                  npcID,
                  after: group.after,
                  stage: group.stage,
                  playedRound:group.completedStage===group.stage?group.completedRound:undefined,
                },
                { background: true },
              );
              if(group.invalidated||S.group!==group||!mgr.valid||playbackBusy())return;
              if (data.battleData.seq > group.after)
                await apply(data.battleData, data.scene);
              else if (data.battleData.seq === group.after) {
                group.last=data.battleData;
                syncCountdown(group.last);
                controls();
              }
            }
          } catch (e) {
            if(rejected(e))return;
            document.getElementById("status").textContent = e.message;
          } finally {
            group.busy = false;
            group.pollPromise = null;
          }
        };
        group.pollNow = () => {
          if (
            !mgr.valid || S.group!==group ||
            group.busy ||
            group.actionPending ||
            playbackBusy()
          )
            return;
          group.pollPromise = poll();
        };
        group.timer = setInterval(group.pollNow, 500);
        if(group.last.roundPreparing&&group.completedRound===group.last.round)group.pollNow();
      } catch (e) {
        if(group&&rejectGroupRevision(context,group,e))return;
        if(group&&S.group!==group)return;
        console.error('多人战斗加载失败', e);
        if(group?.towerBattle){group.invalidated=true;S.group=null;}
        mgr?.dispose();
        BattleMgr.inBattle = false;
        req("UIMgr").uiMgr.hideNetworkUI();
        document.getElementById("status").textContent =
          "群战加载失败：" + e.message;
        if(towerMode)req('Alert').default.show(e.message);
        return false;
      } finally {
        S.groupStarting = false;
      }
    };
    S.installTrainingDummies?.({req,S,startGroupBattle});
    S.startTowerGroupBattle=(npcID,source,floor)=>startGroupBattle(Number(npcID),source,Number(floor)||0,true);
    const MC = req("MessageCenter").MessageCenter;
    MC.on('PVERoleActionNotify',()=>setTimeout(()=>S.group?.pollNow?.(),0),S);
    const listenForStart = () => {
      MC.removeAll(TeamLvFightModel);
      MC.on(
        "PVEBattleDataReInit",
        (event, packet) => {
          const data = packet.JsonData?.length
            ? JSON.parse(
                new TextDecoder().decode(new Uint8Array(packet.JsonData)),
              )
            : null;
          if (data?.localGroupStart) startGroupBattle(data.npcID,null,0,false,data.localGroupBattleID);
          else if (data)
            TeamLvFightModel.initBattle(data, packet.InnerCompetitionData);
        },
        TeamLvFightModel,
      );
    };
    const initialize = TeamLvFightModel.init;
    TeamLvFightModel.init = function () {
      initialize.call(this);
      listenForStart();
    };
    listenForStart();
  }
