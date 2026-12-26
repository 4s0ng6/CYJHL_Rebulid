import {applyBattleVitals} from './battle-vitals.js';
import {registerBattleEnvelope} from '../core/battle-envelopes.js';

function installOrderGuards(req,S,messages,http,model) {
  const {worldOrders,tradeKey,crystals:{select}}=globalThis.MapleCompatibility;
  const trades=new Set(worldOrders.map(name=>'User.'+name));
  const tradeCurrent=(id,revision)=>typeof id==='string' && id.startsWith(String(S.roleID)+'-') &&
    !S.conflict && S.ready && !S.reloading && Number.isSafeInteger(revision) && revision>=(S.revision??0);
  registerBattleEnvelope({req},'worldTrade',meta=>tradeCurrent(meta.id,meta.revision));
  const choices=new Set(['User.chooseUsedItemAward','User.gemChooseUsedItemAward']);
  const preview='User.getUsedItemAward';
  let offer;
  const current=(id,revision)=>offer && id===offer.key && offer.role===S.roleID &&
    offer.generation===S.sessionGeneration && !S.conflict && !S.reloading &&
    Number.isSafeInteger(revision) && revision>=(S.revision??0);
  registerBattleEnvelope({req},'crystalBox',meta=>current(meta.id,meta.revision));
  const dispatch=messages.dispatch;
  messages.dispatch=function(name,data,...rest){
    const restore=(name==='User.playerCure'||name==='User.EndRecoverMP') && data?.localRecovery;
    if(trades.has(name) && (data?.eRet===1||restore) && !tradeCurrent(data.localTradeKey,data.localRevision)){
      if(!data.localRPCID)return;
      data={eRet:0,localRPCID:data.localRPCID,message:'交易记录已更新'};
    }else if(restore) applyBattleVitals(req,restore);
    if(name===preview && data?.localBoxKey){
      if(Number(model.curItemId)!==select || data.itemID!==select || data.localRevision<(S.revision??0))return;
      offer={key:data.localBoxKey,role:S.roleID,generation:S.sessionGeneration};
    }
    if(choices.has(name) && data?.localBoxOrderKey){
      if(!current(data.localBoxOrderKey,data.localRevision)){
        if(!data.localRPCID)return;
        data={eRet:0,localRPCID:data.localRPCID,message:'宝箱已更新'};
      }else offer=null;
    }
    return dispatch.call(this,name,data,...rest);
  };
  const send=http.sendRequest;
  http.sendRequest=function(name,params,...rest){
    // Bind before the original queue. Its retry resends the same revision.
    if(trades.has(name)) {
      if(!S.ready || S.reloading || S.conflict || !S.roleID)return;
      params={...params,localTradeKey:params?.localTradeKey??tradeKey(S.roleID,S.revision)};
      if(name==='User.BeginRecoverMP')params.flag=Number(req('IceBedModel').IceBedModel.getIceBed())||0;
      if(name==='User.restVein' && req('CopyFightModel').CopyFightModel.copyType===99)
        params.localTeamCompetition=true;
    }
    if(name===preview && Number(params?.itemID)===select)offer=null;
    if(choices.has(name) && Number(params?.itemID)===select){
      if(!offer || Number(model.curItemId)!==select || offer.role!==S.roleID ||
          offer.generation!==S.sessionGeneration || S.conflict || S.reloading)return;
      params={...params,localBoxKey:offer.key};
    }
    return send.call(this,name,params,...rest);
  };
}

export function installInventory({req,S,rpc}){
const MC=req('MessageCenter').MessageCenter;
    const cf = req("CFMgr");
    const { NetMgr } = req("NetMgr");
    const switchInventory = req("InventoryModel").InventoryModel;
    installOrderGuards(req,S,MC,NetMgr.http,switchInventory);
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
