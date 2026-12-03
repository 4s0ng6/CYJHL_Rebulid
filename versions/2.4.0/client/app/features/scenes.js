export function installScenes({req,S,rpc}){

    const sceneMgr = req("GSceneMgr").GSceneMgr,
      MC = req("MessageCenter").MessageCenter;
    req("NPCManager").NPCManager.showInstEntrUI = function (npcID) {
      req("BundleMgr").default.prefabs.load(
        "fuben/InstEntrUI",
        cc.Prefab,
        (error, prefab) => {
          if (error || !prefab) {
            document.getElementById("status").textContent =
              "副本入口加载失败，请重新点击入口";
            return;
          }
          const node = cc.instantiate(prefab);
          if (!node) {
            document.getElementById("status").textContent =
              "副本入口加载失败，请重新点击入口";
            return;
          }
          node.active = true;
          const view =
            node.getComponent("InstEntrUI") || node.addComponent("InstEntrUI");
          view.setData({ npcID });
          req("PopUpMgr").PopUpMgr.addPopUp(node);
        },
      );
    };
    function portalButton() {
      document.getElementById("shadow-valley-entry")?.remove();
      const portal = {
        1096: [30001, "进入危虎山副本", 1240, 1040],
        // Task 215800/217190 spawns NPC 16796 at BrushNpc 5.
        40081: [16796, "进入幽影谷", 1043.21, 958.85],
      }[sceneMgr.curSceneID];
      if (!portal) return;
      const [id, name, x, y] = portal,
        scene = sceneMgr.scene;
      if (!scene._currentSceneNpc[id]) {
        const n = req("NpcFactory").NpcFactory.createSceneObj({ id });
        n.setPosition(cc.v3(x, y));
        scene.add2Scene(n);
        scene._currentSceneNpc[id] = n;
      }
    }
    MC.on(
      req("EvName").EvName.SCENE_CHANGED,
      () => setTimeout(portalButton, 0),
      S,
    );
    const instUI = req("InstEntrUI").InstEntrUI.prototype,
      instStart = instUI.start;
    instUI.start = function () {
      instStart.call(this);
      if (this.dungeonID === 2) this.btns[3].active = false;
    };

}
