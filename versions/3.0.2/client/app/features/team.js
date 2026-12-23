import {pageEndpoint} from '../core/endpoints.js';
export function installTeam({req,S,rpc}){
    const { CopyTeamModel } = req("CopyTeamModel"),
      { CopyFightModel } = req("CopyFightModel"),
      { Net } = req("Net"),
      { WebSocketModel } = req("WebSocketModel");
    CopyTeamModel.openCopyEnter = function (type, shengyuanHell = false) {
      S.shengyuanHell = shengyuanHell === true && type === globalThis.MapleShengyuanHell.copyType;
      CopyFightModel.setSelectCopyModel(type);
      const endpoint=pageEndpoint();
      Net.serverUrl=endpoint.url;Net.serverPort=endpoint.port;
      S.enteringCopy = true;
      Net.closeWebSocket();
      WebSocketModel.openSocketNet("team");
    };
    const socketFactory = req("WebSocketFactory").WebSocketFactory,
      connected = socketFactory.successConnect;
    const initSocket = Net.init;
    const heartbeat = Net.update;
    Net.update = function () {
      if (!S.group) return heartbeat.call(this);
      // Rendering a large effect can delay the WebView event queue. Allow a
      // full heartbeat window before treating a delayed Pong as a lost link.
      this.sendMsg("Ping", {});
      this.checked = false;
      clearTimeout(this.checkIndex);
      this.checkIndex = setTimeout(() => this.checkLink(), 15000);
    };
    Net.init = function (url, port, callback) {
      const net = this;
      initSocket.call(this, url, port, (success) => {
        if (success) {
          callback?.(true);
          return;
        }
        req("UIMgr").uiMgr.hideNetworkUI();
        clearTimeout(WebSocketModel.cTimeUpdate);
        WebSocketModel.cTimeUpdate = null;
        if (S.group && !S.group.reconnecting) {
          const group = S.group;
          group.reconnecting = true;
          let attempts = 0;
          const reconnect = () => {
            if (S.group !== group) return;
            net.closeWebSocket();
            initSocket.call(net, url, port, (success) => {
              if (success) {
                group.reconnecting = false;
                return;
              }
              if (++attempts < 3) setTimeout(reconnect, 1000 * attempts);
              else {
                group.reconnecting = false;
                S.connectionProblem(reconnect, () => net.closeWebSocket());
              }
            });
          };
          setTimeout(reconnect, 1000);
          return;
        }
        S.connectionProblem(
          () => net.connectWebSocket(callback),
          () => {
            S.enteringCopy = false;
            net.closeWebSocket();
            document.getElementById("status").textContent =
              "已取消连接，可重新进入";
          },
        );
      });
    };
    socketFactory.successConnect = function (inTeam) {
      if(S.openingCrossMatch&&WebSocketModel.curSocket==='chat'){S.openingCrossMatch=false;return;}
      if (S.enteringCopy && WebSocketModel.curSocket === "team") {
        S.enteringCopy = false;
        return connected.call(this, false);
      }
      return connected.call(this, inTeam);
    };
    const multi = req("MultiPlayerModel").MultiPlayerModel;
    const originalSetEnterToScene = multi.setEnterToScene;
    multi.setEnterToScene = function (...args) {
      const payload = args.find((arg) => arg && typeof arg === "object" && Object.hasOwn(arg, "mapId"));
      S.copyNextMap = Number(payload?.mapId || 0);
      return originalSetEnterToScene.apply(this, args);
    };
    const destroyCopyState = CopyFightModel.destroy;
    CopyFightModel.destroy = function (...args) {
      const nextMap = Number(S.copyNextMap || 0);
      const tigerGearMap = this.specGearMap?.find(
        (row) => Number(row.SrcMap) === 40016 && Number(row.DstMap) === 40020,
      );
      const preserveTigerBagua =
        this.copyType === 2 && tigerGearMap && [40016, 40017, 40020].includes(nextMap);
      const preserveShadow = this.copyType === 5 && nextMap >= 40069 && nextMap <= 40079;
      S.copyNextMap = 0;
      // CopyFightModel.destroy only clears per-copy context. Keep the whole
      // context when Cocos destroys the previous scene while entering the copy;
      // restoring only the opened pillars would lose killed-master/boss state.
      const preserveShengyuan = this.copyType === globalThis.MapleShengyuanHell.copyType && nextMap &&
        req('CFMgr').getItem(nextMap,'dynamicmap')?.fuben === globalThis.MapleShengyuanHell.copyType;
      if (preserveTigerBagua || preserveShadow || preserveShengyuan) return;
      return destroyCopyState.apply(this, args);
    };
    multi.getCurCopyOritionXY = function () {
      const cf = req("CFMgr"),
        cfg = cf.getCopyConstData(CopyFightModel.copyType);
      const p =
        cfg?.point ||
        Object.values(cf.getTable("copyconstant")).find(
          (c) => c.entrance === req("GSceneMgr").GSceneMgr.curSceneID,
        )?.point;
      return { x: p?.[0] ?? 520, y: p?.[1] ?? 40 };
    };
    const { TeamLvFightModel } = req("TeamLvFightModel"),
      { BattleMgr } = req("BattleMgr"),
      { RoleBaseInfo } = req("RoleBaseInfo");

}
