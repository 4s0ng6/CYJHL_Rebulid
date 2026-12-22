// Reuse the original NPC dialogue, prefabs and refinement requests.
export function installWorkshop({req, rpc}) {
  const {ResMgr} = req("ResMgr"), loadGroup = ResMgr.loadGroup;
  async function open(kind) {
    if (req("BattleMgr").BattleMgr.inBattle)
      return req("Alert").default.show("请先结束当前战斗");
    const data = kind === "recast" ? await rpc("checkLive",{}, {accept:[1,2]}) : null;
    const [path, name] = {
      inherit: ["shopUI/EquipmentInheritanceUI", "EquipInhert"],
      wash: ["shopUI/EquipWashUI", "EquipWashUI"],
      recast: ["forgingUI/ForgingSystemUI", "ForgingSystemUI"],
      gem: [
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
    if (kind === "gem")
      req("DemonModel").DemonModel.resetUIData();
    const child = cc.instantiate(content);
    child.active = true;
    frame.middleNode.addChild(child);
    const view = child.getComponent(name) || child.addComponent(name);
    if (data) view.setData({ data });
  }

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
        localRecast: "recast",
      }[id];
      if (kind) {
        this.closeConvstnBoard();
        return open(kind).catch((e) =>
          req("Alert").default.show(e.message),
        );
      }
      return choose.apply(this, arguments);
    };
  }
  ResMgr.loadGroup = function (items, progress, done, skip) {
    if (!items?.length) {
      setTimeout(() => done?.([]), 0);
      return;
    }
    return loadGroup.call(this, items, progress, done, skip);
  };
}
