export function installInventory({req,S,rpc}){
const MC=req('MessageCenter').MessageCenter;
    const cf = req("CFMgr");
    const { NetMgr } = req("NetMgr");
    const switchInventory = req("InventoryModel").InventoryModel;
    const parseEquipment = switchInventory.parseEq,
      updateEquipment = switchInventory.updateEq;
    switchInventory.parseEq = function (id, row) {
      const item = parseEquipment.call(this, Number(id), row);
      // Older saves encoded an empty socket list as {}. The original actor
      // treats any truthy value as demon equipment and then dereferences its
      // missing punch configuration while equipping it.
      if (!Array.isArray(item.crystalIds)) delete item.crystalIds;
      return item;
    };
    switchInventory.updateEq = function (id, row) {
      const parents = req("InhertEquipModel").InhertEquipModel.allInhertEquips,
        parent = parents[id],
        before = this.getEquipmentInfo(id);
      updateEquipment.call(this, id, row);
      if (parent && before?.itemID === this.getEquipmentInfo(id)?.itemID)
        parents[id] = parent;
      const entity = req("UserModel").UserModel.entity,
        item = this.getEquipmentInfo(id),
        slot = cf.getItem(item?.itemID, "item")?.EquipType;
      if (!entity || !slot || entity.getEquipment(slot)?.id !== Number(id))
        return;
      entity.putOffEquipment(slot);
      entity.crystalDic = this.crystalDic;
      entity.putOnEquipment(
        new (req("Equipment"))(
          {
            id: item.id,
            type: item.type,
            itemID: item.itemID,
            attrs: item.attrs,
            numAttr: item.numAttr,
            crystalIds: item.crystalIds,
          },
          parents[id] || 0,
        ),
        slot,
      );
      MC.dispatch(req("EvName").EvName.CHANGE_ROLE_INFO);
      MC.dispatch(req("EvName").EvName.UPDATE_PLAYER_EVENT);
    };
    switchInventory.reqPutOnEquipment = async function (slot, id, previous) {
      if (S.switchingEquipment) return;
      S.switchingEquipment = true;
      try {
        await rpc("equipWeapon", {
          EquipmentType: Number(slot),
          itemID: Number(id),
        });
        const entity = req("UserModel").UserModel.entity,
          item = id ? this.getEquipmentInfo(id) : null;
        entity.crystalDic = this.crystalDic;
        entity.putOffEquipment(Number(slot));
        req("RoleBaseInfo").RoleBaseInfo.putOnEquipment(
          Number(slot),
          Number(id) || null,
        );
        if (item) {
          const parent =
            req("InhertEquipModel").InhertEquipModel.allInhertEquips[id] || 0;
          entity.putOnEquipment(
            new (req("Equipment"))(
              {
                id: item.id,
                type: item.type,
                itemID: item.itemID,
                attrs: item.attrs,
                numAttr: item.numAttr,
                crystalIds: item.crystalIds,
              },
              parent,
            ),
            Number(slot),
          );
        }
        entity.crystalDic = this.crystalDic;
        this.freshEquipWeap(Number(slot), Number(id));
        MC.dispatch(req("EvName").EvName.CHANGE_ROLE_INFO);
        MC.dispatch(req("EvName").EvName.UPDATE_PLAYER_EVENT);
        this.showLoadEquipTip(Number(slot), Number(id), previous);
      } catch (error) {
        req("Alert").default.show(error.message);
      } finally {
        S.switchingEquipment = false;
      }
    };
    const eqUtils = req("EqUtils").EqUtils;
    eqUtils.isDemonedEquip = function (e) {
      const uid = e.uID ?? e.id,
        itemID =
          req("InhertEquipModel").InhertEquipModel.allInhertEquips[uid] ||
          e.itemId ||
          e.itemID;
      return Array.isArray(e.crystalIds);
    };
    const inheritance = req("InhertEquipModel").InhertEquipModel,
      inheritSources = inheritance.getInhertEquipData;
    inheritance.getInhertEquipData = function () {
      const list = inheritSources.call(this),
        cf = req("CFMgr"),
        item = cf.getItem(this.selectEquipData.itemId, "item"),
        inventory = req("InventoryModel").InventoryModel,
        eq = req("EqUtils").EqUtils,
        stars = new Set([
          1042, 1142, 1242, 1342, 1442, 1542, 2042, 2142, 2242, 2342, 2442,
          2542,
        ]);
      for (const [id, row] of Object.entries(inventory.equipmentDic)) {
        if (
          !stars.has(row.itemID) ||
          row.type !== 2 ||
          String(id) === String(this.selectEquipData.uID) ||
          inventory.checkEquipLocked(Number(id)) ||
          list.some((e) => String(e.uID) === id)
        )
          continue;
        const cfg = cf.getItem(row.itemID, "item");
        if (
          cfg.EquipType === item.EquipType &&
          cfg.WeaponType === item.WeaponType
        )
          list.push(eq.equipChangeNormalEq(id, row));
      }
      return list;
    };
    const partnerDetail = req("PartnerDetailUI").PartnerDetailUI?.prototype;
    if (partnerDetail) {
      const refresh = partnerDetail.updateCurrentPartner;
      partnerDetail.updateCurrentPartner = function () {
        refresh.call(this);
        this.upgradeBtn.active = !!this.partnerData.nextLvLimit;
      };
    }

}
