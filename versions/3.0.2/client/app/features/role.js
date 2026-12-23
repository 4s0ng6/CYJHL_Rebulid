export function installRogueRoleInitialization(model, messages, changeEvent) {
  const init = model.init;
  model.init = function (...args) {
    // Native Bootstrap3 can run after the companion has registered the model.
    // Reuse its existing subscription until the message bus removes it.
    if (!messages.dict.get(changeEvent)?.some(([, owner]) => owner === this))
      return init.apply(this, args);
  };
  model.init();
}

// Keep item, book and checkpoint projections in a single CFMgr wrapper. Native
// combat tables and already-populated checkpoint rows remain unchanged.
export function installRoleConfig(config, rules = globalThis.MapleCompatibility) {
  const read = config.getItem;
  config.getItem = function (id, table) {
    const row = read.apply(this, arguments);
    if (table === "rogue_book" && row)
      return globalThis.MapleRogueBooks.view(row, config.getTable("skill"), config.getTable("rogue_book"));
    return rules.displayRow(table,id,row);
  };
}

export function installRole({req,S,rpc}){
    const messages=req('MessageCenter').MessageCenter;
    const driver=req('DriverModel').DriverModel,select=driver.reqBuyMount;
    driver.reqBuyMount=function(id,type=0){
      const row=req('CFMgr').getItem(id,'mount');
      if(!row?.replace||type!==0)return select.apply(this,arguments);
      // Bind the confirmed upgrade to the same old mount the shop displayed.
      this.curSelectMounstId=id;
      const owned=req('RoleOtherInfo').RoleOtherInfo.mountObj;
      return req('NetMgr').NetMgr.http.sendRequest(req('HttpConst').HttpConst.BUY_MOUNT,{
        moutsID:Number(id),type,roleID:req('RoleBaseInfo').RoleBaseInfo.roleID,
        upgradeFrom:Object.hasOwn(owned,row.replace)?row.replace:0,
      });
    };
    S.applyWardrobe=function(change){
      if(Number(req('RoleBaseInfo').RoleBaseInfo.roleID)!==change.roleID)return false;
      if(change.slots){
        req('MakeUpModel').MakeUpModel.tempData=Object.fromEntries(
          Object.entries(change.slots).map(([slot,id])=>[slot,[id||0]]));
      }else{
        driver.curSelectMounstId=change.mount;
        if(change.replace)delete req('RoleOtherInfo').RoleOtherInfo.mountObj[change.replace];
      }
      return true;
    };
    const titles = req('AchieveUI').AchieveUI.prototype, getTitles = titles.getPayerTitleData;
    titles.getPayerTitleData = function (page) {
      return getTitles.call(this, page).filter(row => S.allowedTitles?.has(row.id));
    };

    messages.on(
      req("HttpConst").HttpConst.ROGUE_ENTER_FLOOR,
      (_, data) => {
        if (data.eRet === 1 && data.currentMapData?.mded)
          req("RogueModel").RogueModel.eliteMap = data.currentMapData.mded;
      },
      S,
    );
    messages.on(
      req("HttpConst").HttpConst.GET_ROGUE_EXCHANGE_GOODS,
      (_, data) => {
        if (data.recipeRows)
          Object.assign(req("CFMgr").getTable("rogue_store"), data.recipeRows);
      },
      S,
    );
    // The offline login bypasses the remote model registration step.
    installRogueRoleInitialization(req("RogueRoleModel").RogueRoleModel,
      messages, req("HttpConst").HttpConst.ROGUE_CHNG);
    messages.on(
      req("HttpConst").HttpConst.ROGUE_INIT_OPTION,
      (_, data) => {
        const entity = req("RogueRoleInfo").RogueRoleInfo.entity;
        if (data.eRet === 1 && entity) entity.updateUltimateSkills();
      },
      S,
    );
    for(const key of ["ItemConsumeNotify","ExploreBoxOpenNotify"])req("MessageCenter").MessageCenter.on(
      key,
      async () => {
        // Team-entry materials are consumed over the original socket protocol.
        // Acknowledge that server revision before the next local autosave.
        S.pendingRequests++;
        try {
          const role = await fetch("/api/role").then((r) => r.json());
          if (
            (role.adminRevision || 0) === S.adminRevision &&
            role.revision >= S.revision
          )
            S.revision = role.revision;
        } finally {
          S.pendingRequests--;
        }
      },
      S,
    );
    const teamModel = req("CopyTeamModel").CopyTeamModel,
      memberLook = teamModel.getRoleMembersData;
    teamModel.getRoleMembersData = function (data, name, id) {
      // The original protobuf sends appearance as uint32, including signed
      // saved values. Decode it before applying the original face calculation.
      const look = memberLook.call(
        this,
        { ...data, appearBase: data.appearBase | 0 },
        name,
        id,
      );
      if (Object.hasOwn(data, "roleAge")) look.age = Number(data.roleAge);
      return look;
    };
    const tianji = req("TianJiWuXingModel").TianJiWuXingModel;
    tianji.getTianJiStatus = function (id) {
      return this.tianJiLockDatas?.[id]?.status === 1;
    };
    tianji.checkObstacleNpc = function (rows) {
      const next = Object.fromEntries(rows.map(row => [row.Id, row])), changes = [];
      for (const [id, old] of Object.entries(this.ObstacleData))
        if (!next[id] || next[id].PosIndex !== old.PosIndex)
          changes.push({ ...old, active: false });
      for (const row of rows)
        if (!this.ObstacleData[row.Id] || this.ObstacleData[row.Id].PosIndex !== row.PosIndex)
          changes.push({ ...row, active: true });
      this.ObstacleData = next;
      this.addObstaclePos(next);
      this.addObstaclePos(changes);
      messages.dispatch(req("EvName").EvName.CHANGE_OBSTACLE_NPC, changes);
    };
    installRoleConfig(req("CFMgr"));
    const userModel = req("UserModel").UserModel,
      setupEntity = userModel.setupEntity;
    userModel.setupEntity = function (...args) {
      const result = setupEntity.apply(this, args),
        base = req("RoleBaseInfo").RoleBaseInfo;
      base.luckNum = base.luckBase;
      req("MadUtils").applyRoleBase(this.entity,base.ageBase);
      return result;
    };
    const delegate = req("DelegateModel").DelegateModel;
    for (const method of [
      "reqGetEvaluate",
      "reqGetHouseKeeper",
      "reqGetHelperCallList",
    ]) {
      const original = delegate[method];
      delegate[method] = async function (...args) {
        await req("BundleMgr").default.loadBundle("delegateBundle");
        return original.apply(this, args);
      };
    }
    const ranking = req("RankMainUI").RankMainUI.prototype,
      rankStart = ranking.start;
    ranking.start = function () {
      rankStart.call(this);
      // A local response can arrive between onLoad and start. start clears the
      // original list, so redraw an already delivered list instead of losing it.
      if (this.playerRankData?.length) {
        this.showTopRankUI();
        this.showSelfRankUI();
      }
    };
    // Popup reuse can set furniture data before Cocos runs onLoad.
    const furniture = req("SpecialNpcUI").SpecialNpcUI.prototype,
      furnitureLoad = furniture.onLoad,
      furnitureData = furniture.setNpcData;
    furniture.setNpcData = function (data, type) {
      if (this.checkBtn) return furnitureData.call(this, data, type);
      this.objectData = data;
      this.typeId = type;
      this.localFurnitureData = [data, type];
    };
    furniture.onLoad = function () {
      furnitureLoad.call(this);
      if (this.localFurnitureData) {
        const args = this.localFurnitureData;
        this.localFurnitureData = null;
        furnitureData.apply(this, args);
      }
    };
    const sceneMap = req("GSceneMap").GSceneMap.prototype;
    const addSceneObject = sceneMap.add2Scene;
    sceneMap.add2Scene = function (node) {
      if (node.parent === this.objectlayer) return;
      if (node.parent) node.removeFromParent(false);
      return addSceneObject.call(this, node);
    };
    req("PartnerScene").default.prototype.addPartnerNpcs = async function (
      reset = false,
      initial = false,
    ) {
      const scene = this.scene;
      const valid = () =>
        scene &&
        this.scene === scene &&
        cc.isValid(scene.node) &&
        req("GSceneMgr").GSceneMgr.scene === scene;
      if (
        !valid() ||
        scene.player?.active === false ||
        [1121, 1138, 40038].includes(scene.id)
      )
        return;
      if (reset) this.removeSelfPartners();
      const ids = req("PartnerModel").PartnerModel.getPartnerIds();
      for (const id of Object.keys(this.partners))
        if (!ids.includes(Number(id))) {
          scene.removeFromScene(this.partners[id].node);
          delete this.partners[id];
        }
      if ((await this.checkMarryScene()) || !valid()) return;
      const point = req("UserModel").UserModel.getPlayerPos(),
        utils = req("MapUtils").MapUtils,
        grid = utils.gameCoor2Grid(point.x, point.y, cc.v2()),
        center = scene.grid.getNode(grid.x, grid.y),
        targets = initial
          ? ids.map(() => center)
          : this.getRandomEndNodes(this.getGrids(grid), ids.length);
      this.localPartnerPending ||= new Set();
      const pending = this.localPartnerPending;
      await Promise.all(
        ids.map(async (id, index) => {
          if (this.partners[id] || pending.has(id)) return;
          const target = targets[index] || center;
          if (!target) return;
          pending.add(id);
          try {
            const node = await req("UserModel").UserModel.getPartnerNode(id);
            if (!valid()) {
              node.destroy();
              return;
            }
            req("MadUtilsTS").MadUtilsTS.changeLayerFor(
              node,
              req("LayerMask").LayerMask.map,
            );
            scene.add2Scene(node);
            const avatar = node.getComponent("PartnerAvatar");
            this.partners[id] = avatar;
            node.setPosition(
              utils.grid2GCenterCoor(target.x, target.y, cc.v2()),
            );
            avatar.setToPos(target);
            avatar.checkLogin();
          } finally {
            pending.delete(id);
          }
        }),
      );
    };
    const itemUtils = req("ItemUtils"),
      parseEq = itemUtils.parseEq,
      parseGems = itemUtils.parseCrystalData;
    S.installEquipmentRuntime(req);
    itemUtils.parseEq = function (id, row) {
      const item = parseEq.call(this, Number(id), row);
      if (item.crystalIds && !Array.isArray(item.crystalIds))
        item.crystalIds = null;
      return item;
    };
    itemUtils.parseCrystalData = function (data) {
      return parseGems.call(
        this,
        Object.fromEntries(
          Object.entries(data || {}).filter(([id]) => /^\d+$/.test(id)),
        ),
      );
    };
    const lang = req("LangMgr"),
      getText = lang.getText;
    lang.getText = function (id) {
      if (id === "localRecast") return "装备重铸";
      const {descriptions} = globalThis.MapleCompatibility.crystals;
      return descriptions[Number(id)] ?? getText.apply(this, arguments);
    };
    const story = req("StoryDialogMgr").default,
      showReward = story.addShowRewardUI1;
    story.addShowRewardUI1 = function (
      items,
      e,
      equips,
      others,
      callback,
      knacks,
      gemIDs,
    ) {
      const regular = { ...items },
        gems = [...(gemIDs || [])];
      S.rewardGemCounts = {};
      for (const [id, n] of Object.entries(regular)) {
        if (req("CFMgr").getItem(id, "item")?.Type !== 25) continue;
        delete regular[id];
        if (!gemIDs?.length) {
          const matches = Object.entries(
            req("InventoryModel").InventoryModel.crystalDic,
          )
            .filter(([, g]) => g.itemId == id)
            .sort((a, b) => Number(b[0]) - Number(a[0]));
          let left = n;
          for (const [uid, g] of matches) {
            if (left <= 0) break;
            gems.push(Number(uid));
            S.rewardGemCounts[uid] = Math.min(left, g.num || 1);
            left -= g.num || 1;
          }
        }
      }
      return showReward.call(
        this,
        regular,
        e,
        equips,
        others,
        callback,
        knacks,
        gems,
      );
    };
    const rewardUI = req("RewardUI").RewardUI.prototype,
      showGems = rewardUI.setMateriaDataInfo,
      showEquip = rewardUI.addEquip;
    rewardUI.setMateriaDataInfo = function (ids) {
      const start = this._numArray.length;
      showGems.call(this, ids);
      for (let i = start; i < this._numArray.length; i++)
        this._numArray[i] =
          S.rewardGemCounts?.[ids[i - start]] ||
          req("InventoryModel").InventoryModel.crystalDic[ids[i - start]]
            ?.num ||
          1;
    };
    rewardUI.addEquip = function () {
      showEquip.apply(this, arguments);
      if (this._numArray.at(-1) === undefined)
        this._numArray[this._numArray.length - 1] = 1;
    };

}
