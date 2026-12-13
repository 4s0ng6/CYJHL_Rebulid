import '../../rules/endless-paths.js';
import '../../rules/endless-cycle.js';
import {showEndlessResult} from './endless-result.js';

export function setupEndlessOutwit(req,node,p,run) {
  const view=node.getComponent('RogueOutwitUI') || node.addComponent('RogueOutwitUI');
  view.prefabName=null;
  view.onClickUse=event=>p.act('fight',{outwitSkill:event.node.tag1});
  view.onClickNotUse=()=>p.act('fight');
  view.onLoad=function() {
    req('UIComponent').UIComponent.prototype.onLoad.call(this);
    this.item.removeFromParent(false);
    this.content.removeAllChildren();
    for (const id of run.outwitSkills) {
      const row=cc.instantiate(this.item);
      this.setItem(row,id);
      const cloud=globalThis.MapleEndlessRules.cloudHand;
      if (id===cloud?.skillID && Number.isSafeInteger(run.floor) && run.floor>0) {
        const description=row.getChildByName('des').getComponent(cc.Label);
        description.string='偷得 '+cloud.basePerFloor*run.floor+' 两银子，另有 '+cloud.bonusPercent+
          '% 概率多得 '+cloud.bonusPerFloor*run.floor+' 两。';
        description.overflow=cc.Label.Overflow.SHRINK;
      }
      this.content.addChild(row);
    }
    this.btnNotUse.active=run.season>=4;
    this.addButtonListen(this.btnNotUse,this,this.onClickNotUse);
  };
  node.addComponent(cc.BlockInputEvents);
}

// Only the commands accepted by the run ledger reach the native animation and
// calculation callbacks. The ordinary RogueModel and its HTTP listeners own a
// different run; this manager only listens to its own BattlePanel.
export function createEndlessBattle({req,rpc,getQuickItems = () => [],isCurrent,onState,onError}) {
  const rules = globalThis.MapleEndlessRules;
  const world = req('BattleMgr').BattleMgr;
  const events = req('EvName').EvName;
  const types = req('BtActionType').BtActionType;
  const config = req('CFMgr');
  let current = null;

  function owns(fight) {
    return fight === current && isCurrent() && (!fight.manager || (fight.manager.valid && world.mgr === fight.manager));
  }
  function disposeEndlessManager() {
    if (!this.valid) return;
    this.valid = false;
    this.parent = null;
    req('MessageCenter').MessageCenter.removeAll(this);
    this.removeBtPanel();
    this.battleResLoader?.dispose();
    this.battleResLoader = null;
    this.bs?.end();
    this.bs = null;
  }
  function close() {
    const fight = current;
    current = null;
    if (fight?.resultNode && cc.isValid(fight.resultNode,true))
      req('PopUpMgr').PopUpMgr.removePopUp(fight.resultNode);
    const manager = fight?.manager;
    if (!manager?.valid) return;
    const foreground = world.mgr === manager;
    if (foreground) {
      world.inBattle = false;
      if (fight.loading) req('UIMgr').uiMgr.hideNetworkUI();
    }
    manager.dispose();
    if (foreground) {
      world.mgr = fight.previousManager;
      world.mode = fight.previousMode;
    }
  }
  function fail(fight, error) {
    if (!owns(fight)) return;
    close();
    onError(error.message || '无尽轮回战斗中断，请重新进入当前节点');
  }
  function deliver(fight, state) {
    if (!owns(fight)) return;
    close();
    onState(state);
  }
  function play(bs, command) {
    switch (command.t) {
      case types.SKILL: return bs.castSkill(command.id,command.skillID,0,command.useMp);
      case types.ITEM: return bs.usePotion(command.id,command.itemID);
      case types.BREATHE: return bs.breathe(command.id);
      case types.ESC: return bs.escape(command.id);
      case types.CONCEDE: return bs.concede(command.id);
      default: throw Error('无法还原此战斗行动');
    }
  }
  function sameBattle(fight, state) {
    return state?.run?.id === fight.runID && state.run.battle?.id === fight.id;
  }
  async function act(fight, command) {
    if (!owns(fight) || fight.pending) return;
    fight.pending = true;
    try {
      const reply = await rpc(rules.methods.act, {runID:fight.runID, battleID:fight.id,
        revision:fight.state.revision, action:'battleAction', command}, {accept:[0,1],background:true});
      if (!owns(fight)) return;
      if (reply.eRet !== 1) {
        if (!reply.state) throw Error(reply.message);
        if (reply.state.revision !== fight.state.revision) return deliver(fight,reply.state);
        req('Alert').default.show(reply.message || '当前无法执行该战斗行动');
        return;
      }
      fight.state = reply.state;
      if (command.t === types.ITEM) fight.itemCounts[command.itemID]--;
      const manager = fight.manager;
      play(manager.bs, command);
      manager.btPanel.emit(events.PLAY_BATTLE_ITEM);
      if (sameBattle(fight,reply.state) === Boolean(manager.bs.over))
        throw Error('战斗进度已更新，请重新进入当前节点');
    } catch (error) { fail(fight,error); }
    finally { fight.pending = false; }
  }
  async function complete(fight) {
    if (!owns(fight) || fight.finishing) return;
    fight.finishing = true;
    try {
      // Most fights already settled with the final action. A lethal opening
      // move can finish the native animation before the player has acted.
      if (sameBattle(fight,fight.state)) {
        const reply = await rpc(rules.methods.act, {runID:fight.runID, battleID:fight.id,
          revision:fight.state.revision, action:'battleResult'}, {background:true});
        if (!owns(fight)) return;
        fight.state = reply.state;
      }
      const outcome = fight.state.run?.lastBattle || fight.state.lastResult;
      if (!fight.state.run || outcome?.id !== fight.id) return deliver(fight,fight.state);
      try {
        await showEndlessResult({req,fight,outcome,owns,finish:() => deliver(fight,fight.state)});
      } catch (error) {
        if (!owns(fight)) return;
        deliver(fight,fight.state);
        req('Alert').default.show(error.message || '本场战斗已结算，无法显示战斗结算界面');
      }
    } catch (error) { fail(fight,error); }
  }

  function preparePanel(fight, panel, input) {
    const actor = panel.bs.entityA;
    const mediator=panel.getComponent(req('BattlePanelMediator').BattlePanelMediator);
    const cloud=rules.cloudHand;
    if (cloud && input.playerData.outwitSkill===cloud.skillID) {
      const helper=mediator.battleDisplay.btDesHelper;
      const nativeCreate=helper.createPItem, states=req('RecordTypes').STATES;
      helper.createPItem=function(description,record) {
        const status=record.t===states && record.d?.[0]===actor.battleID && record.d?.[1];
        const rate=status===cloud.baseStatus ? cloud.basePerFloor : status===cloud.bonusStatus ? cloud.bonusPerFloor : null;
        if (rate!==null && typeof description==='string') {
          const original=req('LangMgr').getText(config.getItem(status,'buff').Description);
          const amount=Number.isSafeInteger(input.floor) && input.floor>0 ? rate*input.floor : null;
          description=description.replace(original,Number.isSafeInteger(amount) ? '银两+'+amount : '银两增加');
        }
        return nativeCreate.call(this,description,record);
      };
    }
    panel.createItemList = () => Object.entries(fight.itemCounts).flatMap(([key,num]) => {
      const id = Number(key), row = config.getItem(id,'item');
      return num > 0 && row?.Type === 2 && !row.fightlimit?.length &&
        [2,3,6,23,24,25,33].includes(row.Effect) && [0,2].includes(Number(row.combat_type))
        ? [{id,num,cd:actor.getItemCD(id),avail:true}] : [];
    });
    panel.getQuickItemList = () => {
      const items = new Map(panel.createItemList().map(row => [row.id,row]));
      return getQuickItems().flatMap(id => items.has(id) ? [items.get(id)] : [])
        .sort((a,b) => Number(a.cd > 0) - Number(b.cd > 0));
    };
    // RoguePanel normally checks the ordinary rogue skill book for breathing.
    // Keep that check local to this instance, including after a role switch.
    const originalClick = panel.onActionBtnClick;
    panel.node.off(events.BATTLE_BTN_CLICK,originalClick,panel);
    panel.node.on(events.BATTLE_BTN_CLICK,button => {
      if (!owns(fight) || fight.pending) return;
      if (Number(button) !== 3) return originalClick.call(panel,button);
      if (!actor.inTurn) return;
      const inner = Object.keys(input.playerData.skillMap).filter(id => config.getItem(Number(id),'skill')?.Type === 3);
      const tip = inner.length <= 1 ? 437 : actor.hp.remaining >= actor.hp.limit ? 81 : actor.mp.remaining <= 0 ? 82 : null;
      if (tip) return req('Alert').default.show(req('LangMgr').getText(tip));
      panel.performBreathe(actor.battleID);
    },panel);
    mediator.removeDisabledBtn(5);
  }
  async function open(state) {
    if (!state.run?.battle || !isCurrent()) return;
    if (current && owns(current) && sameBattle(current,state)) return;
    close();
    const fight = current = {id:state.run.battle.id,runID:state.run.id,state};
    try {
      const response = await rpc(rules.methods.state,{runID:fight.runID,battleID:fight.id},{accept:[0,1],background:true});
      if (!owns(fight)) return;
      if (response.state && !sameBattle(fight,response.state)) return deliver(fight,response.state);
      const input = response.nativeBattle;
      if (response.eRet !== 1 || input?.id !== fight.id) throw Error(response.message || '无法读取本场战斗');
      fight.state = response.state;
      fight.npcID = input.npcID;
      fight.itemCounts = {...input.itemCounts};
      if (world.inBattle) throw Error('请先结束当前战斗');
      const bs = rules.createBattle(req,input);
      const manager = new (req('RogueBattleMgr').RogueBattleMgr)();
      // B1v1Base.dispose schedules a global inBattle reset. A later battle
      // can already own that flag when the microtask runs.
      manager.dispose = disposeEndlessManager;
      req('MessageCenter').MessageCenter.removeAll(manager);
      manager.bs = bs;
      fight.manager = manager;
      fight.previousMode = world.mode;
      fight.previousManager = world.mgr || null;
      world.mode = req('BattleTypes').BattleTypes.ROGUE_PVE;
      // A suspended ordinary manager owns its own callbacks and battle cache.
      // Only borrow the foreground renderer for the lifetime of this panel.
      world.mgr = manager;
      manager.parent = world;
      world.inBattle = true;
      manager.listen4ActionNew = command => act(fight,command);
      manager.onBattleComplete = () => complete(fight);
      const load = manager.loadBattleRes;
      manager.loadBattleRes = async function (...args) {
        await load.apply(this,args);
        if (!owns(fight)) throw Error('战斗场景已关闭');
        const loader = this.battleResLoader, loadForm = loader.nextRogueLoadBattleRes;
        if (input.forms.length) loader.nextRogueLoadBattleRes = async function (...form) {
          await loadForm.apply(this,form);
          if (!owns(fight)) throw Error('战斗场景已关闭');
        };
      };
      const nativeStart = bs.start;
      bs.start = function () {
        if (!owns(fight)) throw Error('战斗场景已关闭');
        const panel = manager.btPanel.getComponent('RoguePanel');
        preparePanel(fight,panel,input);
        const first = nativeStart.call(this);
        // Materialize confirmed rounds in the original engine before exposing
        // another turn. The last play cache is displayed normally on resume.
        for (const command of input.journal) {
          this.flush();
          panel.flushRecorder();
          play(this,command);
        }
        return first;
      };
      fight.loading = true;
      try {
        await manager.initBattleSystemNew(bs.entityA,bs.entityB,input.seed);
      } finally {
        fight.loading = false;
        // A failed animated load can finish by allocating the static fallback
        // after disposal. Release any late loader or panel owned by this fight.
        if (!owns(fight) && !manager.valid) {
          manager.removeBtPanel();
          manager.battleResLoader?.dispose();
          manager.battleResLoader = null;
        }
      }
    } catch (error) {
      if (owns(fight)) {
        req('UIMgr').uiMgr.hideNetworkUI();
        fail(fight,error);
      }
    }
  }
  return {open,close,active:() => !!current && owns(current)};
}
