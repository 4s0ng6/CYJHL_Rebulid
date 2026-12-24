import {pageEndpoint} from './endpoints.js';
import {state,status} from './state.js';
import {installNetwork} from './network.js';
import {installRendering} from './rendering.js';
import {installPersistence} from './persistence.js';
import {handlesRPCFailure} from './rpc.js';
import {ensureCompatible} from './compatibility.js';
import {installServerSelection} from './server-selection.js';
import {installConnectionDialogs} from './connection-dialog.js';
import {installResourceRepairs} from './resource-repairs.js';
function verifyRole(data,roleID,serverID){
  // Older single-realm saves omit serverID and belong to realm one.
  if(!Number.isSafeInteger(Number(roleID))||Number(roleID)<=0||
     Number(data.roleID)!==Number(roleID)||Number(data.serverID??1)!==Number(serverID))
    throw Error('读取角色身份不匹配，请重新登录');
}
export function createRuntime(){
  if(/MapleBZOnline\//.test(navigator.userAgent))document.getElementById('tools').hidden=true;
  localStorage.setItem('colorver','0');
  const languageURL=new URL(location.href),language=localStorage.getItem('lang');
  if(language&&!languageURL.searchParams.has('lang')){languageURL.searchParams.set('lang',language);history.replaceState(null,'',languageURL);}

  const nativeFetch=installNetwork(state);installRendering(state);
  let account = new URLSearchParams(location.search).get("account") || "";
  state.showLogin = function () {
    const generation=state.sessionGeneration;
    return window.MapleBZLogin(account,nativeFetch).then(data=>{
      if(!data.accountSessionID)throw Error('账号登录协议不匹配，请更新配套服务端');
      if(state.contentBlocked||generation!==state.sessionGeneration){
        void state.discardContentSession({accountSessionID:data.accountSessionID});
        throw Object.assign(new Error(state.contentBlocked?'配套内容不一致，请重新进入游戏':'登录身份已变化，旧登录已取消'),{code:state.contentBlocked?'CONTENT_COMPATIBILITY':'SESSION_CHANGED'});
      }
      account=data.account;state.accountSessionID=data.accountSessionID;return data;
    });
  };
  state.expireSession=function(){
    if(!state.sessionID||state.logoutPending)return;
    state.conflict=true;
    return state.logout({save:false});
  };
  state.connectionProblem = function (retry, cancel) {
    if(state.logoutPending)return;
    const req=window.__require,ui=req('UIMgr').uiMgr,node=ui.connectionFailedUI;
    installConnectionDialogs(req);
    const panel=node.getComponent('NetFail');panel.setClosable(true);
    panel.callback=choice=>{req('PopUpMgr').PopUpMgr.removePopUp(node,false);if(choice===1)retry?.();else cancel?.();};
    req('PopUpMgr').PopUpMgr.addPopUp(node,req('LayerMgr').LayerMgr.topLayer);
  };
  window.addEventListener("error", (e) => status("启动错误：" + e.message));
  window.addEventListener("unhandledrejection", (e) => {
    console.error(e.reason);
    status("运行错误：" + (e.reason?.message || e.reason));
  });
  state.logout = async function ({save=true}={}) {
    if (state.logoutPending) return;
    state.logoutPending = true;
    try {
      await state.closeEndlessPage?.();
      // Import invalidates every old session. Its restored data must not be
      // overwritten by the old client, and a rejected save must not trap login.
      if (save && state.ready && !state.conflict) await state.save?.();
    } catch (e) {
      console.warn("退出前保存未完成：" + e.message);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      await nativeFetch("/local/logout", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ accountSessionID:state.accountSessionID,sessionID: state.sessionID, roleID: state.roleID, serverID:state.serverID }),
        headers: {'X-Local-Server':String(state.serverID||1)},
      });
    } catch (e) {
      console.warn("退出会话未确认：" + e.message);
    } finally {
      clearTimeout(timer);
      state.sessionID = null;
      state.accountSessionID = null;
      state.ready = false;
      state.conflict = true;
      state.resetSessionNetwork?.();
      state.logoutPending = false;
      await state.openAccountLogin?.();
    }
  };
  state.installMain = function () {
    const { TESDKHelper } = window.__require("TESDKHelper");
    TESDKHelper.init = function () {};
    TESDKHelper.trackEvent = function () {};
    TESDKHelper.loginSet = async function () {};
    const { Startscreen } = window.__require("startscreen");
    const onLoad = Startscreen.prototype.onLoad;
    Startscreen.prototype.onLoad = function () {
      if (this.restartBtn) onLoad.call(this);
      this.msgLabel.string = '正在加载游戏资源…';
      cc.director.once(cc.Director.EVENT_AFTER_DRAW, () => {
        document.getElementById('splash').hidden = true;
        document.getElementById('status').hidden = true;
      });
    };
    const start=Startscreen.prototype.start;
    Startscreen.prototype.start=async function(){
      const host=window.MapleBZHost;
      if(host?.resourcesPreparing?.()){
        await new Promise(resolve=>{
          state.extractProgress=(percent,complete)=>{
            this.msgLabel.string='正在解压游戏资源…';
            this.percentage.string=percent+'%';
            if(complete){delete state.extractProgress;resolve();}
          };
          state.extractProgress(host.resourceProgress(),false);
          if(!host.resourcesPreparing())state.extractProgress(100,true);
        });
      }
      return start.call(this);
    };
    for (const extension of [".mp3", ".ogg", ".wav", ".m4a"]) {
      const download = cc.assetManager.downloader._downloaders[extension];
      cc.assetManager.downloader.register(
        extension,
        function (url, options, callback) {
          download(/^(blob:|data:)/.test(url)?url:url+".raw", options, callback);
        },
      );
    }
  };
  state.install = function () {
    const req = window.__require;
    state.installSystems();
    if (state.extras) req("PackageModel").PackageModel.getMaxPackageNum = state.extras.expandedCapacity;
    const reloadLink = document.querySelector('a[href="/"]');
    reloadLink.onclick = (e) => {
      e.preventDefault();
      state.reloadRole();
    };
    document.getElementById("logout-game").onclick = async (e) => {
      e.preventDefault();
      await state.logout();
    };
    let refreshingModules=false;
    setInterval(async () => {
      if (!state.sessionID || state.conflict) return;
      try {
        const r = await state.checkHeartbeat();
        if(!r)return;
        if(Object.hasOwn(r,'localWeatherWindow'))state.applyWeatherWindow?.(r.localWeatherWindow);
        if(state.ready&&!refreshingModules&&r.localModules&&
          r.localModules.revision!==state.localModules?.revision){
          // Reread the policy and its matching role projection together.
          // Native battles finish with the snapshot that opened them.
          refreshingModules=true;
          try{await state.reloadRole();}finally{refreshingModules=false;}
        }
      } catch {}
    }, 20000);
    const { LoginMgr } = req("LoginMgr"),
      { loginModel } = req("LoginModel"),
      { NetMgr } = req("NetMgr"),
      { sListModel } = req("ServerListModel"),
      { RoleBaseInfo } = req("RoleBaseInfo");
    state.cancelContentRequests = function () {
      // Native HttpClient packets are [method, params, failure, ...]. Remove
      // queued writes before aborting XHRs; settle Promise RPC listeners too.
      const seen=new Set();
      for(const client of [NetMgr.http,NetMgr.loginHttp,NetMgr.selectHttp]){
        if(!client||seen.has(client))continue;seen.add(client);
        const packets=[...(client._cache?.splice(0)||[]),client._curCacheData];
        client._isRequesting=false;client._curCacheData=null;
        for(const packet of packets)try{if(typeof packet?.[2]==='function')packet[2]();}catch{}
      }
      req('UIMgr').uiMgr.hideNetworkUI();
    };
    const http = req("HttpClient").HttpClient.prototype;
    // Bind requests before entering the native HTTP queue so delayed cancels
    // and paid accelerations cannot be applied to a later breakthrough.
    const breakMethods = new Set(['OnHookBreak','OnCheckBreak','useItemAddition','beginHookBreakList','onQueueCheckBreak',
      'getHookBreakList','stopBreaklist','removeBreakQueue','addBreakQueue',
      'goldBreakCurrentSkill','goldBreakAllSkill','onBatchBreakByGold'].map(key=>'User.'+key));
    const send = http.sendRequest;
    http.sendRequest = function (method,p,...args) {
      if (breakMethods.has(method)) p = {...p,localBreakID:state.localBreakID ?? null};
      return send.call(this,method,p,...args);
    };
    installConnectionDialogs(req);
    installResourceRepairs();
    http.nextHttpUrl = function () {
      if (this.ipListObj) this.ipListObj.index = 0;
      return Promise.resolve();
    };
    const {port,http:host}=pageEndpoint();
    for (const name of ["MadHttpClient", "MadHttpClientNew"]) {
      const proto = req(name)[name].prototype,
        encode = proto.getPostData;
      proto.getPostData = function (packet) {
        packet[1] ||= {};
        packet[1].localSession = state.sessionID;
        return encode.call(this, packet);
      };
    }
    const oldInit = sListModel.init;
    sListModel.init = function (cfg) {
      const local = JSON.parse(JSON.stringify(cfg));
      for (const c of Object.values(local.cfglist)) {
        c.url = location.origin + "/server-list.json";
        c.type = 2;
      }
      this.LoginPort = this.GamePort = this.SelectPort = port;
      return oldInit.call(this, local);
    };
    LoginMgr.login = function (callback) {
      RoleBaseInfo.userAccount = account;
      cc.sys.localStorage.setItem("firstInBz", "1");
      callback();
    };
    for(const method of ['logout','gotoLogin','nativeChangeAccountFunc','webChangeAccountFunc','resetCleanRoleData'])LoginMgr[method]=()=>state.logout();
    const nativeLogin=loginModel.login;
    const showSelection=installServerSelection({state,req,host,port,enter:async serverID=>{
      const generation=state.sessionGeneration,accountSessionID=state.accountSessionID;
      const clearLogin=()=>{
        state.closeFusionEditor?.();state.localModules=null;
        state.ready=false;state.conflict=true;state.sessionID=null;state.sessionServerID=null;state.roleID=null;
        state.spawnData=null;state.revision=0;state.lifeEpoch=0;state.adminRevision=0;RoleBaseInfo.roleID=0;
      };
      const previous={sessionID:state.sessionID,roleID:state.roleID,serverID:state.sessionServerID||state.serverID||1};
      clearLogin();
      if(previous.sessionID)await state.discardContentSession(previous);
      let session;
      try {
      status("正在读取云端角色…");
      const responseLogin=await nativeFetch('/local/session',{
        method:'POST',headers:{'Content-Type':'application/json','X-Local-Server':String(serverID)},
        body:JSON.stringify({accountSessionID})
      });
      session=await responseLogin.json();
      if(generation!==state.sessionGeneration){await state.discardContentSession(session);return;}
      if(!responseLogin.ok){
        if(responseLogin.status===401){state.accountSessionID=null;void state.openAccountLogin();}
        throw Error(session.error||'进入服务器失败');
      }
      if (!session.sessionID) throw Error(session.error);
      if(state.contentBlocked){await state.discardContentSession(session);return;}
      if(Number(session.serverID)!==serverID){await state.discardContentSession(session);throw Error('服务器身份不匹配，请更新配套服务端');}
      state.serverID=serverID;
      state.sessionServerID=serverID;
      state.sessionID = session.sessionID;
      state.roleID = session.roleID;
      const response=await fetch('/local/load'),save=await response.json();
      if(generation!==state.sessionGeneration){await state.discardContentSession(session);return;}
      if(!response.ok)throw Error(save.error||'读取角色失败');
      if(state.contentBlocked){clearLogin();return;}
      verifyRole(save,session.roleID,serverID);
      if(state.applyMartialModules?.(save.localModules)===false)return;
      state.creationPending=save.creationPending===true;
      state.revision = save.revision;
      state.spawnData = save.map;
      for (const h of [NetMgr.http, NetMgr.loginHttp, NetMgr.selectHttp])
        h.setUrlAndPort({ index: 0, svrList: [host] }, port, serverID);
      const catalogResponse=await fetch('/api/catalog'),catalog=await catalogResponse.json();
      if(generation!==state.sessionGeneration){await state.discardContentSession(session);return;}
      if(!catalogResponse.ok)throw Error(catalog.error||'读取角色配置失败');
      if(state.contentBlocked){clearLogin();return;}
      state.allowedTitles = new Set(catalog.titles || []);
      RoleBaseInfo.userAccount = account;
      RoleBaseInfo.roleID = save.roleID;
      req('LocalStorageMgr').LocalStorageMgr.setItem('_GS'+save.roleID,JSON.stringify(save.map));
      return await nativeLogin.call(loginModel,{account});
      } catch(error) {
        if(generation===state.sessionGeneration)clearLogin();
        if(session?.sessionID&&!state.contentBlocked)await state.discardContentSession(session);
        throw error;
      }
    }});
    let accountLoginPending;
    state.openAccountLogin=function(){
      if(accountLoginPending)return accountLoginPending;
      const hadRole=!!RoleBaseInfo.roleID;
      state.closeFusionEditor?.();state.localModules=null;
      state.ready=false;state.conflict=true;state.sessionID=null;state.roleID=null;state.spawnData=null;
      state.revision=0;state.adminRevision=0;state.lifeEpoch=0;state.sessionServerID=null;
      state.chatScope='local';state.pendingSoloBattle=false;state.group=null;state.rebirthPending=false;
      state.resetSessionNetwork?.();
      req('Net').Net.handCloseNetWork();
      req('WebSocketFactory').WebSocketFactory.closeSocket();
      if(hadRole){LoginMgr.cleanBattle();const save=req('SaveDataMgr').SaveDataMgr;save.killRoleClear();save.changeAccountResetModel();}
      RoleBaseInfo.roleID=0;
      req('PopUpMgr').PopUpMgr.cleanupAll(true);
      req('GSceneMgr').GSceneMgr.clearPlayer();
      req('GSceneMgr').GSceneMgr.destroy();
      req('UIMgr').uiMgr.hideNetworkUI();
      status('请登录账号');
      accountLoginPending=state.showLogin().then(()=>{
        status('请选择服务器');showSelection();
      }).finally(()=>{accountLoginPending=null;});
      return accountLoginPending;
    };
    loginModel.showPrologue = async function () {
      try {
        const contract=await ensureCompatible(nativeFetch);
        if(state.contentBlocked){location.reload();return;}
        state.contentContract=contract;
        window.MapleBZHost?.confirmUpdate?.(contract.contentID,contract.clientReleaseID);
      }
      catch(error){
        state.blockContent(error);
        if(window.MapleBZHost?.checkForUpdate)void state.contentBlockPromise.finally(()=>window.MapleBZHost.checkForUpdate());
        status(error.message);document.getElementById('status').hidden=false;
        req('Alert').default.show(error.message);
        return;
      }
      return state.openAccountLogin();
    };
    const gotoMap = loginModel.gotoMap;
    loginModel.gotoMap = function (id, pos) {
      const saved = state.spawnData;
      state.spawnData = null;
      if (
        !pos &&
        saved &&
        String(id) === saved.savedMapID &&
        (saved.spawnX || saved.spawnY)
      )
        pos = cc.v3(saved.spawnX, saved.spawnY);
      return gotoMap.call(this, id, pos);
    };
    const oldLoad = loginModel.loadGame;
    loginModel.loadGame = function (data) {
      if(state.contentBlocked)return;
      if(state.applyMartialModules?.(data.localModules)===false)return false;
      state.revision = data.revision;
      if(state.lifeEpoch!==(data.lifeEpoch||0)){
        state.closeFusionEditor?.();
        state.closeEndlessPage?.();
      }
      state.lifeEpoch = data.lifeEpoch || 0;
      state.setFusionProjection?.(data,true);
      state.rebirthPending = false;
      state.conflict = false;
      state.pendingSoloBattle = false;
      state.adminRevision = data.adminRevision || 0;
      state.localBreakID = data.OnhookObj?.localBreakID ?? null;
      state.realm = Number.isInteger(data.realm) && data.realm > 0 ? data.realm : null;
      state.adminSkillIDs = data.adminSkillIDs || [];
      state.breakthroughStats = data.breakthroughStats || null;
      const st = req("SkillTable").SkillTable;
      st.dic = {};
      st._skillByClazz = {};
      st.skillknackmodel = req("SkillKnackModel").SkillKnackModel;
      const result = oldLoad.call(this, data);
      state.applyFusionToWorld?.();
      req("NonBattleBuffModel").NonBattleBuffModel.setBufferTotalTime(data.hanyusuiTime || 0);
      req("RoleOtherInfo").RoleOtherInfo.gengudanTime = data.genguTime || 0;
      RoleBaseInfo.goodEvilCamp = data.goodAndEvilData?.type || 0;
      req("RoleOtherInfo").RoleOtherInfo.setBloodEndTime(
        data.bloodEndTime || 0,
      );
      state.ready = true;
      window.MapleBZHost?.accountReady?.();
      status("云端存档已加载");
      return result;
    };
    state.reloadRole = async function () {
      if (state.reloading || state.creationPending) return;
      if (req("BattleMgr").BattleMgr.inBattle || state.group?.mgr?.battleUI)
        return status("请在战斗结束后重新读取角色");
      state.reloading = true;
      const generation=state.sessionGeneration;
      const wasReady = state.ready;
      state.ready = false;
      try {
        await state.closeEndlessPage?.();
        if(generation!==state.sessionGeneration)return false;
        status("正在重新读取角色…");
        const contract = await ensureCompatible(nativeFetch);
        if(generation!==state.sessionGeneration)return false;
        if(state.contentBlocked){location.reload();return false;}
        state.contentContract = contract;
        const deadline = Date.now() + 15000;
        while (state.saving || state.pendingRequests) {
          if (Date.now() > deadline)
            throw Error("当前操作尚未完成，请稍后重试");
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        if(generation!==state.sessionGeneration)return false;
        const response = await fetch("/local/load"),
          data = await response.json();
        if(generation!==state.sessionGeneration)return false;
        if(state.contentBlocked)return false;
        if (!response.ok || !data.baseValueAy)
          throw Error(data.error || "读档失败");
        verifyRole(data,state.roleID,state.sessionServerID??state.serverID??1);
        // Apply the original role decoder directly. Do not restart the page,
        // login flow or scene loader: existing map assets and actors stay live.
        if(loginModel.loadGame(data)===false)return false;
        state.conflict = false;
        const { MessageCenter } = req("MessageCenter"),
          events = req("EvName").EvName;
        MessageCenter.dispatch(events.CHANGE_ROLE_INFO);
        MessageCenter.dispatch(events.UPDATE_PLAYER_EVENT);
        status("当前角色已重新读取");
        return true;
      } catch (e) {
        if(generation!==state.sessionGeneration)return false;
        state.ready = state.contentBlocked || e.code === 'CONTENT_COMPATIBILITY' ? false : wasReady;
        if(e.code === 'CONTENT_COMPATIBILITY'){
          state.blockContent(e);
          state.conflict=true;document.getElementById('status').hidden=false;
          req('Alert').default.show(e.message);
        }
        status("重新读取失败：" + e.message);
        return false;
      } finally {
        state.reloading = false;
      }
    };
    const other = req("RoleOtherInfo").RoleOtherInfo,
      degree = other.getDegreeLv;
    other.getDegreeLv = function () {
      return state.realm ?? degree.call(this);
    };
    const user = req("UserModel").UserModel,
      setupEntity = user.setupEntity;
    user.setupEntity = function () {
      const result = setupEntity.apply(this, arguments);
      globalThis.MaplePlayerResourceLimits.bindWorld(RoleBaseInfo, this.entity);
      state.applyFusionToWorld?.();
      this.entity?.updateUltimateSkills();
      if (this.entity?.mp)
        Object.defineProperty(this.entity.mp, "limit", {
          configurable: true,
          get() {
            return this.finalValue;
          },
          set(value) {
            this._limit = this.finalValue;
          },
        });
      return result;
    };
    const { MessageCenter } = req("MessageCenter"),
      dispatch = MessageCenter.dispatch;
    MessageCenter.dispatch = function (name, data) {
      // Ignore queued old HTTP/socket notifications after compatibility fails.
      if(state.contentBlocked)return;
      if (data?.localRevision)
        state.revision = Math.max(state.revision, data.localRevision);
      if (data?.localSessionExpired) {
        state.expireSession();
      }
      if (data?.localUnsupported) {
        status(data.message);
        req("UIMgr").uiMgr.hideNetworkUI();
        // Native callbacks do not handle the local eRet=0 failure code.
        // Promise RPC callers already display their rejected operation once.
        if (data.eRet === 0 && !handlesRPCFailure(name))
          req("Alert").default.show(data.message);
      }
      // Native shop callbacks read the latest selection, which can have
      // changed while the previous purchase was still in flight.
      if(name==='User.BuyFashion'||name==='User.BuyMount'){
        if(data?.eRet!==1||data.localRevision<state.revision)return;
        if(data.localWardrobe&&!state.applyWardrobe?.(data.localWardrobe))return;
      }
      if (breakMethods.has(name)) {
        if (data?.localUnsupported || data?.localRevision < state.revision) return;
        if (data && Object.hasOwn(data,'localBreakID')) state.localBreakID=data.localBreakID;
      }
      const result=dispatch.apply(this, arguments);
      if(['User.equipSkill','User.equipWeapon','User.changeSkillKnack','User.skillGrasp'].includes(name)&&data?.eRet===1&&state.ready){
        const settingsRevision=data.localModules?.revision;
        if(settingsRevision===state.localModules?.revision){
          state.setFusionProjection?.(data);state.refreshFusionEditor?.();
        }else if(settingsRevision>state.localModules?.revision)void state.reloadRole();
      }
      return result;
    };
    installPersistence(state,req);
  };

  return state;
}
