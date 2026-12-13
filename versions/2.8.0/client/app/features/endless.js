import '../../rules/endless-paths.js';
import '../../rules/endless-cycle.js';
import {createEndlessPage} from './endless-page.js';
import {installEndlessScenes} from './endless-scene.js';
import {createEndlessBattle} from './endless-battle.js';

export function installEndless({req,S,rpc}) {
  const {methods} = globalThis.MapleEndlessRules;
  const scene = req('GSceneMgr').GSceneMgr;
  const user = req('UserModel').UserModel;
  const colors = req('ColorVerModel').ColorVerModel;
  const battle = req('BattleMgr').BattleMgr;
  const config = req('CFMgr');
  const identity = () => [S.sessionGeneration,S.sessionID,S.serverID,S.roleID,S.lifeEpoch].join('/');
  const atHomeGate = () => scene.mode !== scene.modeMap.rogue &&
    Object.values(config.getBuildHouseData() || {}).some(row => Number(row.mapid_real) === scene.curSceneID);
  let page = null, transport = null, leaving = null;
  const rooms = installEndlessScenes(req, () => page);
  const current = p => page === p && p.owner === identity() && S.ready && !S.conflict &&
    !S.logoutPending && !S.contentBlocked;

  async function leave() {
    const p = page;
    if (!p) return leaving;
    rooms.resetSprint(p);
    page = null;
    p.closeAdvance?.();
    p.closeNetwork?.();
    p.combat.close();
    p.view?.destroy();
    if (!p.home) return;
    S.endlessTransition = true;
    const work = (async () => {
      try {
        await p.travel?.catch(() => {});
        if (scene.mode !== scene.modeMap.endless) return;
        scene.mode = p.home.mode;
        user.moveMode = p.home.moveMode;
        if (p.colorEntered) await new Promise(done => colors.changeColorBeforeOut(done));
        // Account switching clears scene objects itself after ending the old session.
        if (S.sessionGeneration === p.generation && S.sessionID === p.sessionID && !S.contentBlocked)
          await scene.go2Scene(p.home.mapID, p.home.pos);
      } finally {
        rooms.releasePlayer(p);
        S.endlessTransition = false;
        leaving = null;
      }
    })();
    leaving = work;
    return work;
  }

  function feedback(message) {
    const node = new cc.Node('EndlessNotice');
    const label = node.addComponent(cc.Label);
    label.fontSize = 25;
    label.string = message;
    node.color = cc.Color.BLACK;
    node.addComponent(cc.LabelOutline).color = cc.Color.WHITE;
    req('LayerMgr').LayerMgr.bulletTitleLayer.addChild(node);
    cc.tween(node).by(2,{position:cc.v3(0,150,0)}).call(() => node.destroy()).start();
  }

  async function render(p) {
    if (!current(p) || !p.view) return;
    const run = p.state?.run;
    if (p.screen === 'run' && run?.selected) {
      const room = scene.scene;
      if (room?.endlessNodeID !== run.selected.id || room.endlessRunID !== run.id) {
        if (p.travel) return;
        p.loading = true;
        p.view.render(p);
        scene.mode = scene.modeMap.endless;
        user.moveMode = 0;
        S.endlessTransition = true;
        try {
          p.travel = (async () => {
            if (!p.colorEntered) {
              p.colorEntered = true;
              await new Promise(done => colors.changeColorBeforeEnter(done, 0));
            }
            if (current(p)) await rooms.load(p);
          })();
          await p.travel;
        } catch (error) {
          if (current(p)) {
            feedback(error.message || '节点场景加载失败');
            p.travel = null;
            await leave();
          }
          return;
        } finally {
          p.loading = false;
          p.travel = null;
          if (current(p)) S.endlessTransition = false;
        }
        if (!current(p)) return;
      }
      rooms.updateActor(scene.scene,run);
    }
    try { await p.view.render(p); }
    catch (error) {
      if (!current(p)) return;
      feedback(error.message || '无尽轮回界面加载失败');
      if (p.sheet) { p.sheet = ''; return render(p); }
      await leave();
      return;
    }
    if (current(p) && p.screen === 'run' && run === p.state?.run && run?.phase === 'battle' && !p.needsRefresh)
      p.combat.open(p.state);
  }

  function setState(p, state) {
    if (!current(p) || !Number.isSafeInteger(state?.revision)) return false;
    if (p.state && state.revision < p.state.revision) return false;
    const old = p.state?.run;
    if (old && old.id!==state.run?.id) rooms.resetSprint(p);
    p.state = state;
    p.needsRefresh = false;
    if (p.screen === 'opening' && !state.opening) { p.screen = 'entry'; p.bookID = null; }
    if (old?.phase !== state.run?.phase || old?.id !== state.run?.id) p.sheet = '';
    if (old && !state.run && p.screen === 'run' && state.lastResult) {
      p.screen = 'evaluation';
      p.sheet = '';
    }
    return true;
  }

  async function request(p, method, fields = {}) {
    if (!current(p) || p.busy || p.loading) return;
    p.busy = true;
    p.message = '';
    const previous = transport?.owner === p.owner ? transport.done : null;
    // Always finish an earlier action before a reopened entrance reads the ledger.
    const done = Promise.resolve(previous).catch(() => {}).then(() =>
      current(p) ? rpc(method,fields,{accept:[0,1],background:true}) : null);
    transport = {owner:p.owner,done};
    try {
      const result = await done;
      if (!current(p) || !result) return;
      if (method === methods.rank) {
        if (result.eRet !== 1 || !Array.isArray(result.rows)) throw Error(result.message || '无法读取英雄榜');
        p.ranks = result.rows;
        p.myRank = result.myRank;
        p.sheet = 'rank';
      } else {
        if (!setState(p,result.state)) throw Error(result.message || '轮回进度需要重新读取');
        if (method === methods.start && result.eRet === 1) {
          if (result.state.run) enter(p);
          else if (result.state.opening) p.screen = 'opening';
        }
        p.message = result.message || (p.screen === 'run' ? result.state.run?.notice : '') || '';
        if (result.eRet !== 1 && p.screen === 'run' && p.message) feedback(p.message);
      }
    } catch (error) {
      if (current(p)) {
        p.message = error.message || '轮回请求未完成';
        if (p.screen === 'run') feedback(p.message);
        p.needsRefresh = method !== methods.rank;
      }
    } finally {
      if (transport?.done === done) transport = null;
      p.busy = false;
      await render(p);
    }
  }

  function enter(p) {
    if (!p.state?.run || !current(p)) return;
    const pos = user.getPlayerPos();
    p.home = {mode:scene.mode, mapID:scene.curSceneID, pos:cc.v3(pos.x,pos.y), moveMode:user.moveMode};
    p.screen = 'run';
    p.sheet = '';
    p.message = '';
    // Set the mode when entering the first physical room. The route screen
    // initially rests over the still-valid home scene.
    void render(p);
  }

  async function open(wood) {
    if (page || leaving || !S.ready || S.conflict || S.contentBlocked || S.logoutPending ||
        battle.inBattle || !atHomeGate()) return;
    wood.onClose();
    const p = page = {owner:identity(),generation:S.sessionGeneration,sessionID:S.sessionID,roleID:S.roleID,
      home:null,screen:'entry',sheet:'',state:null,ranks:[],busy:false,loading:false,message:'',needsRefresh:false};
    const quickKey = 'maple.endless.quickItems.' + S.serverID + '.' + S.roleID;
    const travelKey = 'maple.endless.showTravel.' + S.serverID + '.' + S.roleID;
    p.showTravel = cc.sys.localStorage.getItem(travelKey) !== '0';
    p.toggleTravel = () => {
      if (current(p)) {
        p.showTravel = !p.showTravel;
        cc.sys.localStorage.setItem(travelKey,p.showTravel ? '1' : '0');
      }
      return p.showTravel;
    };
    p.redrawTravel = () => render(p);
    p.closeNetwork = () => {
      const panel=p.networkPanel;
      if (!panel || !cc.isValid(panel,true)) return false;
      req('PopUpMgr').PopUpMgr.removePopUp(panel);
      p.networkPanel=null;
      return true;
    };
    p.quickItems = [];
    try {
      const saved = JSON.parse(cc.sys.localStorage.getItem(quickKey));
      if (Array.isArray(saved)) p.quickItems = [...new Set(saved.filter(n => Number.isSafeInteger(n) && n > 0))];
    } catch {}
    p.saveQuickItems = () => {
      if (current(p)) cc.sys.localStorage.setItem(quickKey,JSON.stringify(p.quickItems));
    };
    const idle = () => current(p) && !p.busy && !p.loading && !p.combat.active();
    p.closeAdvance = () => {
      const visible=p.advancePrompt && cc.isValid(p.advancePrompt,true);
      const open=!!(visible || p.advanceOpening);
      p.advanceOpening=null;
      if (visible) req('PopUpMgr').PopUpMgr.removePopUp(p.advancePrompt);
      p.advancePrompt=null;
      return open;
    };
    p.confirmAdvance = async entry => {
      const run=p.state?.run, revision=p.state?.revision;
      if (!idle() || p.sheet || !run || (entry ? run.phase!=='map' || !entry.reachable : run.phase!=='cleared') ||
          p.advanceOpening || (p.advancePrompt && cc.isValid(p.advancePrompt,true))) return;
      const ticket=p.advanceOpening={};
      const lang=req('LangMgr');
      const matches=()=>idle() && p.screen==='run' && !p.sheet && p.state.revision===revision && p.state.run?.id===run.id;
      try {
        const message=entry ? '是否前往'+entry.routeName+'？' : '是否离开本层，前往下一层？';
        const prompt=await req('Alert').default.show(message,
          [{flag:1,name:lang.getText(579)},{flag:0,name:lang.getText(580)}],confirmed=>{
            if (confirmed===1 && matches()) p.act(entry?'enter':'next',entry ? {nodeID:entry.id} : {});
          },'',false);
        prompt.name='EndlessAdvanceConfirm';
        if (p.advanceOpening===ticket && matches()) p.advancePrompt=prompt;
        else req('PopUpMgr').PopUpMgr.removePopUp(prompt);
      } finally { if (p.advanceOpening===ticket) p.advanceOpening=null; }
    };
    p.leave = () => { if (idle()) void leave(); };
    p.exit = () => {
      if (!idle() || p.sheet || p.screen !== 'run' || !p.state?.run) return;
      req('MessageCenter').MessageCenter.dispatch(req('EvName').EvName.STOP_PLAYER);
      p.view.openExitDialog(p);
    };
    p.back = () => {
      if (!idle()) return;
      if (p.closeAdvance() || p.closeNetwork()) return;
      if (p.view?.closeExitDialog()) return;
      if (p.screen === 'opening') {
        if (p.bookID) p.bookID = null;
        else p.screen = 'entry';
        p.message = '';
        return void render(p);
      }
      if (p.sheet === 'pack' && p.view.closePackDialog()) return;
      if (p.sheet === 'shop' && p.view.closeShopDialog()) return;
      if (p.sheet === 'forge' && p.view.closeForgeDialog()) return;
      if (p.sheet) { p.sheet = ''; void render(p); }
      else if (p.screen === 'run') p.exit();
      else void leave();
    };
    p.pack = () => {
      if (!idle()) return;
      p.sheet = 'pack';
      p.packNav = {main:0,item:0,skill:0};
      void render(p);
    };
    p.closePack = () => { if (idle()) { p.sheet = ''; void render(p); } };
    p.showMap = () => {
      if (!idle() || p.sheet || !p.state?.run) return;
      req('MessageCenter').MessageCenter.dispatch(req('EvName').EvName.STOP_PLAYER);
      p.sheet = 'mapPreview';
      void render(p);
    };
    p.toggleSprint = () => { if (idle() && !p.sheet) rooms.toggleSprint(p); };
    p.findEncounter = () => {
      const run=p.state?.run, room=scene.scene;
      if (!idle() || p.sheet || !p.showTravel || !run?.selected || room?.endlessRunID!==run.id || room.endlessNodeID!==run.selected.id) return;
      const target=run.phase==='reward' ? room.endlessChests.values().next().value :
        run.phase==='cleared' ? room.endlessPassage?.getComponent('RogueFloorNpc') : room.endlessEncounter;
      if (target?.node.activeInHierarchy) target.touchEnd();
    };
    p.openForge = () => {
      if (!idle() || p.sheet || !p.state?.run?.selected || p.state.run.phase === 'battle') return;
      p.sheet = 'forge';
      p.forgeEquipmentID = null;
      void render(p);
    };
    p.refresh = () => request(p,methods.state);
    p.rank = () => request(p,methods.rank);
    p.start = () => {
      if (!idle() || !p.state || p.needsRefresh) return;
      if (p.state.run) enter(p);
      else if (p.state.opening) { p.bookID = null; p.screen = 'opening'; void render(p); }
      else void request(p,methods.start,{revision:p.state.revision});
    };
    p.chooseBook = id => {
      if (!idle() || p.screen !== 'opening') return;
      p.bookID = id;
      void render(p);
    };
    p.chooseCareer = careerID => {
      if (idle() && p.screen === 'opening' && p.bookID)
        void request(p,methods.start,{revision:p.state.revision,bookID:p.bookID,careerID});
    };
    p.act = (action,fields = {}) => {
      if (!idle() || !p.state?.run || p.needsRefresh) return;
      return request(p,methods.act,{action,...fields,runID:p.state.run.id,revision:p.state.revision});
    };
    p.interact = () => {
      if (!idle() || p.sheet) return;
      const phase = p.state.run.phase;
      if (phase === 'cleared' && p.state.run.selected?.kind === 'shop') {
        const id = p.state.run.selected.id;
        return p.act('reopenShop')?.then(() => {
          if (idle() && p.state.run?.selected?.id === id && p.state.run.phase === 'shop') p.interact();
        });
      }
      if (phase === 'encounter') {
        if (!p.state.run.outwitSkills?.length) return p.act('fight');
        p.sheet='outwit';
        return void render(p);
      }
      if (phase === 'cleared' || phase === 'map' || phase === 'battle') return;
      p.sheet = phase;
      void render(p);
    };
    p.combat = createEndlessBattle({req,S,rpc,getQuickItems:() => p.quickItems,isCurrent:() => current(p) && p.screen === 'run',
      onState:state => { if (setState(p,state)) { p.message = state.run?.notice || ''; void render(p); } },
      onError:message => {
        if (!current(p)) return;
        p.message = message;
        feedback(message);
        p.needsRefresh = true;
        void render(p);
      }});
    try {
      p.view = createEndlessPage(req);
      await Promise.all([request(p,methods.state),render(p)]);
    } catch (error) {
      if (current(p)) { await leave(); feedback(error.message || '无尽轮回资源加载失败'); }
    }
  }

  const wood = req('MuzhuangBeginUI').MuzhuangBeginUI.prototype;
  const start = wood.start;
  wood.start = function() {
    const result = start.apply(this,arguments);
    if (!atHomeGate()) return result;
    const original = this.btn;
    const dummy = original.parent.getChildByName('LocalDummyTest');
    const button = cc.instantiate(original);
    button.name = 'LocalEndlessEntry';
    original.parent.addChild(button);
    button.getComponent(cc.Button).clickEvents = [];
    button.getComponentInChildren(cc.Label).string = '无尽轮回';
    button.off('click');
    button.on('click', () => open(this));
    const buttons = [original,dummy,button].filter(Boolean);
    const gap = 18;
    const menuWidth = original.parent.width || cc.view.getVisibleSize().width;
    const width = Math.min(original.width, Math.floor((menuWidth-2*gap)/buttons.length)-gap);
    for (const [index,node] of buttons.entries()) {
      node.width = width;
      const bg = node.getChildByName('Background');
      if (bg) bg.width = width;
      const text = node.getComponentInChildren(cc.Label);
      text.overflow = cc.Label.Overflow.SHRINK;
      text.node.width = width-16;
      const widget = node.getComponent(cc.Widget);
      widget.horizontalCenter = (index-(buttons.length-1)/2)*(width+gap);
      widget.updateAlignment();
    }
    return result;
  };

  S.closeEndlessPage = leave;
  S.backEndlessPage = () => { if (!page) return false; page.back(); return true; };
  const messages = req('MessageCenter').MessageCenter;
  messages.on(req('EvName').EvName.SCENE_CHANGED, () => {
    const p = page;
    if (!p || p.loading) return;
    if (scene.mode !== scene.modeMap.endless || scene.scene?.endlessRunID !== p.state?.run?.id) void leave();
  }, S);
  messages.on('localGroupBattleStart', leave, S);
}
