export function installWorkshop({req,S,rpc}){
const {ResMgr}=req('ResMgr'),loadGroup=ResMgr.loadGroup;
    S.openWorkshop = async function (kind) {
      document.getElementById("local-workshop")?.remove();
      if (req("BattleMgr").BattleMgr.inBattle)
        return req("Alert").default.show("请先结束当前战斗");
      S.gemMode = kind === "secondary" ? "secondary" : "";
      const data = kind === "recast" ? await rpc("checkLive",{}, {accept:[1,2]}) : null;
      const [path, name] = {
        inherit: ["shopUI/EquipmentInheritanceUI", "EquipInhert"],
        wash: ["shopUI/EquipWashUI", "EquipWashUI"],
        recast: ["forgingUI/ForgingSystemUI", "ForgingSystemUI"],
        gem: [
          "shopUI/demon/soulCrystal/SoulCrystalRefiningUI",
          "SoulCrystalRefiningUI",
        ],
        secondary: [
          "shopUI/demon/soulCrystal/SoulCrystalRefiningUI",
          "SoulCrystalRefiningUI",
        ],
      }[kind];
      const load = (path) =>
        new Promise((ok, no) =>
          req("BundleMgr").default.prefabs.load(path, cc.Prefab, (e, p) =>
            e ? no(e) : ok(p),
          ),
        );
      const [bg, content] = await Promise.all([
          load("comUI/ShopBgUI"),
          load(path),
        ]),
        node = cc.instantiate(bg);
      node.active = true;
      req("PopUpMgr").PopUpMgr.addPopUp(node);
      const frame =
        node.getComponent("HDShopBgUI") || node.addComponent("HDShopBgUI");
      if (kind === "gem" || kind === "secondary")
        req("DemonModel").DemonModel.resetUIData();
      const child = cc.instantiate(content);
      child.active = true;
      frame.middleNode.addChild(child);
      const view = child.getComponent(name) || child.addComponent(name);
      view._localSecondary = kind === "secondary";
      if (data) view.setData({ data });
      return true;
    };
    const demon = req("DemonModel").DemonModel;
    demon.reqGemRefine = function (gemId, ids, items, attrId = 0) {
      req("NetMgr").NetMgr.http.sendRequest("User.gemRefine", {
        gemId,
        ids,
        items,
        attrId,
        mode: S.gemMode,
      });
    };
    // Keep equipment operations on the original blacksmith / refiner dialogue.
    const board =
      req("ConvstnBoard").default?.prototype ||
      req("ConvstnBoard").ConvstnBoard?.prototype;
    if (board) {
      const renderButtons = board.showAllBtns;
      board.showAllBtns = function (count) {
        const slots = this.moreArrayBtn;
        if (count > slots.length) {
          const first = slots[0],
            second = slots[1],
            third = slots[2],
            step = Math.abs(first.y - third.y) || 80;
          while (slots.length < count) {
            const i = slots.length,
              n = cc.instantiate(i % 2 ? second : first);
            n.removeAllChildren();
            n.setPosition(
              i % 2 ? second.x : first.x,
              first.y - Math.floor(i / 2) * step,
            );
            first.parent.addChild(n);
            slots.push(n);
          }
          this.fourNode.height = Math.max(
            this.fourNode.height,
            Math.ceil(count / 2) * step,
          );
        }
        return renderButtons.call(this, count);
      };
      const buttons = board.setCurrentSelectBtn,
        choose = board.selectCheckBtnCall;
      board.setCurrentSelectBtn = function (type) {
        buttons.call(this, type);
        if (type === 70) this.btnArray.push("localRecast");
      };
      board.selectCheckBtnCall = function (event, id) {
        const kind = {
          1256: "wash",
          3763: "inherit",
          6019112: "gem",
          localSoulSecondary: "secondary",
          localRecast: "recast",
        }[id];
        if (kind) {
          this.closeConvstnBoard();
          return S.openWorkshop(kind).catch((e) =>
            req("Alert").default.show(e.message),
          );
        }
        if (String(id) === "6013318") S.gemMode = "";
        return choose.apply(this, arguments);
      };
    }
    const soul = req("SoulCrystalRefiningUI").SoulCrystalRefiningUI.prototype,
      selectSoul = soul.onSelectCrystal,
      tipSoul = soul.onClickTip;
    soul.onSelectCrystal = function (t, e) {
      selectSoul.call(this, t, e);
      if (this._localSecondary && e[1] > 0) {
        this.isBaodi = false;
        this.totalcost = 400;
        this.gold_price = 100;
        this.glodLabel.string = "100";
        this.label.string =
          "副属性洗炼：保留等级与主属性，在合法范围内随机生成副属性及精炼词条，消耗400点材料及100金条，确认后可选择保留或替换。";
        this.getPathByNode(
          "UpgradeNode/btnSure2/Background/Label",
        ).getComponent(cc.Label).string = "洗炼副属性";
        this.updateBar();
      }
    };
    soul.onClickTip = function () {
      if (this._localSecondary)
        return req("Alert").default.show(
          "本地副属性洗炼：在原配置合法范围内随机生成副属性及精炼词条，保留当前等级与主属性。每次400点材料及100金条，多余精炼值退还魂晶砂。预览后选择保留或替换。",
        );
      return tipSoul.call(this);
    };
    const doubleSoul = req("SoulDoubleAlertUI").SoulDoubleAlertUI.prototype,
      refreshDouble = doubleSoul.refresh;
    doubleSoul.refresh = function () {
      refreshDouble.call(this);
      if (S.gemMode === "secondary")
        this.label.string =
          "是否消耗 " +
          this.gold_price +
          " 金条及下列材料洗炼副属性？保留等级与主属性；预览后可选择保留或替换。";
    };
    ResMgr.loadGroup = function (items, progress, done, skip) {
      if (!items?.length) {
        setTimeout(() => done?.([]), 0);
        return;
      }
      return loadGroup.call(this, items, progress, done, skip);
    };

}
