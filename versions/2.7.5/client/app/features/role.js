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

export function installRole({req,S,rpc}){
const messages=req('MessageCenter').MessageCenter;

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
    const lockNPC = req("NPC94").NPC94.prototype;
    lockNPC.reaction = function () {
      const id = this.origritNpcId;
      if (!req("CFMgr").getItem(id, "gear")) return;
      req("Alert").default.show(
        "选择天机锁操作",
        [
          { flag: 0, name: "开锁" },
          { flag: 1, name: "跳过机关" },
          { flag: 2, name: "取消" },
        ],
        (choice) => {
          if (choice === 0) tianji.OpenTianJiUI(id);
          else if (choice === 1)
            req("Net").Net.sendMsg("OpenGearReq", { gearId: id });
        },
      );
    };
    const config = req("CFMgr"),
      getConfig = config.getItem;
    config.getItem = function (id, table) {
      const row = getConfig.apply(this, arguments);
      // These newer Shadow Valley maps contain working door objects but their
      // checkpoint rows are absent from the supplied original configuration.
      if (
        !row &&
        table === "checkpoint" &&
        [40075, 40076, 40077, 40078].includes(Number(id))
      )
        return {
          ID: Number(id),
          num: 0,
          npc: [],
          activation: "0",
          tip1: 0,
          tip2: 0,
        };
      return row;
    };
    const userModel = req("UserModel").UserModel,
      setupEntity = userModel.setupEntity;
    userModel.setupEntity = function (...args) {
      const result = setupEntity.apply(this, args),
        base = req("RoleBaseInfo").RoleBaseInfo;
      this.entity.age.baseValue = base.ageBase;
      this.entity.curAge = this.entity.age.finalValue;
      base.luckNum = base.luckBase;
      this.entity.hp.remaining = Math.min(
        this.entity.hp.remaining,
        this.entity.hp.finalValue,
      );
      this.entity.hp.limit = Math.min(
        this.entity.hp.limit,
        this.entity.hp.finalValue,
      );
      this.entity.mp.remaining = Math.min(
        this.entity.mp.remaining,
        this.entity.mp.finalValue,
      );
      return result;
    };
    const utils = req("MadUtils"),
      createPlayer = utils.createPlayerBattleEntity;
    // The mainland channel originally gated the casino by a live event.
    // The offline casino is available through its original betting screen.
    const gambling = req("GambingUI").GambingUI.prototype;
    gambling.onEnterGabing = function () {
      if (this.talkNpcState) return;
      const owner = this;
      req("BundleMgr").default.prefabs.load(
        "duchang/duchang2",
        cc.Prefab,
        (error, prefab) => {
          if (error) {
            document.getElementById("status").textContent = error.message;
            return;
          }
          const node = cc.instantiate(prefab);
          req("PopUpMgr").PopUpMgr.addPopUp(
            node,
            req("LayerMgr").LayerMgr.popUpLayer,
          );
          node
            .addComponent("BettingUI")
            .setType(owner.curType, owner.moneyOneself, owner.moneyOther);
        },
      );
    };
    const battleEntity = req("BattleEntity").prototype,
      currentSkills = battleEntity.getCurrentUltimateSkills;
    battleEntity.getCurrentUltimateSkills = function () {
      const explicit = this.localAdminSkills || [];
      return [
        ...new Set([
          ...currentSkills.call(this),
          ...explicit.filter((id) => this.getSkillLv(id) > 0),
        ]),
      ];
    };
    utils.createPlayerBattleEntity = function (data) {
      const player = createPlayer.call(this, data);
      if (Array.isArray(data.adminSkillIDs) || data.localReplaySnapshot)
        player.localAdminSkills = data.adminSkillIDs || [];
      else if (String(player.battleID) === String(S.roleID))
        player.localAdminSkills = S.adminSkillIDs || [];
      player.age.baseValue = data.ageBase ?? 13;
      player.curAge = player.age.finalValue;
      player.hp.remaining = Math.min(player.hp.remaining, player.hp.finalValue);
      player.hp.limit = Math.min(player.hp.limit, player.hp.finalValue);
      player.mp.remaining = Math.min(player.mp.remaining, player.mp.finalValue);
      return player;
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
    const cf = req("CFMgr"),
      getItem = cf.getItem,
      weaponFallback = {
        7761: 1514,
        7762: 1101,
        7763: 1001,
        7764: 1201,
        7765: 1301,
        7766: 1401,
      };
    cf.getItem = function (id, table) {
      const item = getItem.apply(this, arguments);
      if (table === "item" && [10412, 10509].includes(Number(id)) && item)
        return { ...item, Effect: 18 };
      return table === "item" && weaponFallback[id] && item
        ? { ...item, equip: weaponFallback[id], equip1: weaponFallback[id] }
        : item;
    };
    const inventoryDB = req("InventoryDB").InventoryDB,
      originalUse = inventoryDB.useItem;
    inventoryDB.useItem = function (item) {
      if ([10412, 10509].includes(item.ID)) {
        const inventory = req("InventoryModel").InventoryModel;
        inventory.reqGetItemBox(item.ID);
        return true;
      }
      return originalUse.apply(this, arguments);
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
      if (id === "localSoulSecondary") return "魂晶副属性洗炼";
      if (id === "localRecast") return "装备重铸";
      if (Number(id) === 2105635) return "珍品宝石自选箱";
      if (Number(id) === 2305635)
        return "开启后选择一颗珍品魂晶，可用于合成、升级与精炼。";
      return getText.apply(this, arguments);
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
    for (const name of ["BattleEntity", "PlayerBattleEntity"]) {
      const entity = req(name).prototype,
        skillLevel = entity.getSkillLv;
      entity.getSkillLv = function (id) {
        const direct = skillLevel.call(this, id);
        if (direct) return direct;
        const seen = new Set();
        let next = Number(id);
        while (next && !seen.has(next)) {
          seen.add(next);
          next = req("CFMgr").getItem(next, "skill")?.Replace;
          if (next) {
            const lv = skillLevel.call(this, next);
            if (lv) return lv;
          }
        }
        return req("CFMgr").localInnerFusion?.borrowedLevel(this, id) || direct;
      };
    }

}
