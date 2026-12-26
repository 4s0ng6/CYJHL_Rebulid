import {registerBattleEnvelope} from '../core/battle-envelopes.js';

// The native transport queues packets and delivers their notes before the
// response. Tie both parts to the shelf/pickup that was actually displayed.
export function installRogueOrders(req,model,S,silver=globalThis.MapleRogueSilver) {
  const http=req('NetMgr').NetMgr.http, messages=req('MessageCenter').MessageCenter;
  if (http.rogueOrdersInstalled) return;
  http.rogueOrdersInstalled=true;
  const orders=new Set(['rogueBuyStore','rogueSellStore','rogueStoreRefresh','rogueRobStore',
    'rogueStoreTrunkEnd'].map(name=>'User.'+name));
  const key=()=>model.nowTrunkData?.shopKey;
  const weather='User.rogueFloorBuff';
  const pages=new Set(['User.rogueRefreshValuables','User.rogueOutfitting','User.rogueEventOption',
    'User.rogueEnterFloor','User.rogueLeaveHideFloor',weather]);
  const use='User.rgUseItem',preview='User.getUsedItemAward',choose='User.rgChooseUsedItemAward';
  const stoneList='User.getRogueExchangeGoods',stones=new Set([stoneList,'User.rogueExchangeGoods',
    'User.rogueTianjieshiSellStore','User.rgEquipUpgrade']);
  const itemKey=()=>model.nowTrunkData?.itemKey;
  const currentItem=id=>typeof id==='string' && id===itemKey() && !S.conflict;
  // Full-health refusals keep the bag key. A later battle may already
  // have changed the actor by the time that read-only correction arrives.
  const currentVitals=revision=>Number.isSafeInteger(revision) && revision>=(S.revision??0) &&
    S.ready!==false && !S.reloading && !req('BattleMgr')?.BattleMgr?.inBattle;
  registerBattleEnvelope({req},'rogueItem',meta=>currentItem(meta.id) &&
    (meta.revision===undefined || currentVitals(meta.revision)));
  let offer=null;
  const currentPage=id=>typeof id==='string' && id===model.nowTrunkData?.lootKey && !S.conflict;
  registerBattleEnvelope({req},'rogueLoot',meta=>currentPage(meta.id));
  const valid=id=>typeof id==='string' && id===key() && !S.conflict;
  registerBattleEnvelope({req},'rogueShop',meta=>valid(meta.id));
  registerBattleEnvelope({req},'rogueGather',meta=>typeof meta.id==='string' &&
    meta.id===model.nowTrunkData?.gatherKey && !S.conflict);
  // Bind paid resets and level changes to the exact page the player saw.
  const talentRead='User.rgGetTalentData', talentWrites=new Set(['User.rgTalentUpLv','User.rgTalentResetting']);
  let talentKey;
  const talentCurrent=(id,revision)=>typeof id==='string' && id===talentKey && !S.conflict &&
    S.ready!==false && !S.reloading && Number.isSafeInteger(revision) && revision>=(S.revision??0);
  registerBattleEnvelope({req},'rogueTalent',meta=>talentCurrent(meta.id,meta.revision));
  const send=http.sendRequest;
  http.sendRequest=function(method,params,...rest) {
    if (talentWrites.has(method)) {
      if (!talentKey || S.conflict || (params?.localTalentKey && params.localTalentKey!==talentKey)) return;
      params={...params,localTalentKey:talentKey};
    } else if (method===use || method===choose || stones.has(method) ||
        (method===preview && [10340,10341].includes(Number(params?.itemID)))) {
      if (!currentItem(itemKey()) || (params && Object.hasOwn(params,'localRogueItemKey') &&
          !currentItem(params.localRogueItemKey))) return;
      if (method===choose && (!currentItem(offer?.key) || offer.itemID!==Number(params.itemID))) return;
      params={...params,localRogueItemKey:itemKey()};
    } else if (pages.has(method)) {
      if (params && Object.hasOwn(params,'localLootKey') && !currentPage(params.localLootKey)) return;
      const id=model.nowTrunkData?.lootKey;
      if (!currentPage(id)) return;
      params={...params,localLootKey:id};
    } else if (orders.has(method)) {
      if (params && Object.hasOwn(params,'localShopKey') && !valid(params.localShopKey)) return;
      if (!valid(key())) return;
      params={...params,localShopKey:key()};
    }
    return send.call(this,method,params,...rest);
  };
  const dispatch=messages.dispatch;
  messages.dispatch=function(method,data,...rest) {
    if (data?.eRet===1 && (method===talentRead || talentWrites.has(method))) {
      if (typeof data.localTalentKey!=='string' || data.localRevision<(S.revision??0) ||
          (method!==talentRead && !talentCurrent(data.localTalentOrderKey,data.localRevision))) {
        if (!data.localRPCID) return;
        data={eRet:0,localRPCID:data.localRPCID,message:'天赋页已更新'};
      } else talentKey=data.localTalentKey;
    }
    const item=method===use || method===choose || stones.has(method) || (method===preview && data?.localRogueItemKey);
    if (method===use && data?.localUnsupported && data.localRogueItemKey &&
        (!currentItem(data.localRogueItemKey) || !currentVitals(data.localRevision)))
      data={...data,localUnsupported:false};
    if (data?.eRet===1 && ((orders.has(method) && !valid(data.localShopKey)) ||
        (pages.has(method) && !currentPage(data.localLootKey)) ||
        (method===stoneList && data.localStoneType!==model.castOrSellType) ||
        (item && !currentItem(data.localRogueItemKey)))) {
      // Settle any Promise caller without updating inventory or opening a fight.
      if (!data.localRPCID) return;
      data={eRet:0,localRPCID:data.localRPCID,message:'当前探索内容已更新'};
    }
    // Native onStoreTrunkEnd updates the node but leaves isRobbed set.
    // Clear it only after the closing dialog and a matching server receipt.
    if (method==='User.rogueStoreTrunkEnd' && data?.eRet===1)
      model.isRobbed=data.currentMapData.ir===1;
    // Native onSelectBuff only updates fbs. Expose the next key before the
    // selection event opens the following panel. Other panels replace td.
    if (method===weather && data?.eRet===1)
      model.nowTrunkData.lootKey=data.currentMapData.td.lootKey;
    if (item && method!==stoneList && data?.eRet===1) {
      if (method===preview) {
        if (Number(req('InventoryModel').InventoryModel.curItemId)!==data.itemID) return;
        offer={itemID:data.itemID,key:itemKey()};
      } else {
        offer=null;
        model.nowTrunkData.itemKey=data.currentMapData.td.itemKey;
      }
    }
    if (data?.eRet===1 && method==='User.rogueExchangeGoods') model.castData=data.exchangeData;
    return dispatch.call(this,method,data,...rest);
  };

  const util=req('RogueUtil').RogueUtil;
  const showBuy=util.showBuy;
  util.showBuy=function(options,...rest) {
    const id=key(), buy=options?.buyFunc;
    if (id && typeof buy==='function') options={...options,buyFunc:function(...args){
      if (valid(id)) return buy.apply(this,args);
    }};
    return showBuy.call(this,options,...rest);
  };
  util.showStoreEnd=function(index=0) {
    const id=key();
    return this.showCrossEnd(index,()=>{if (valid(id)) model.storeTrunkEnd();});
  };
  const exchange=req('RogueExchangeUI').RogueExchangeUI||req('RogueExchangeUI').default;
  const lang=req('LangMgr'), alert=req('Alert').default;
  const info=req('RogueRoleInfo').RogueRoleInfo;
  const item=req('RogueExBuyItem').RogueExBuyItem.prototype, open=item.onClick;
  // The shelf quotes one unit. Keep the original quote for quantity changes
  // and use the same order total for the confirmation and balance check.
  item.onClick=function() {
    const limit=this.getLimit(), discount=info.trGainBuff[1];
    if (limit<2 || model.isRobbed || !discount) return open.call(this);
    const {id,costNum}=this.getData(), tip=lang.getText(3589);
    const orderTotal=n=>silver.adjustedSilver(costNum*n,discount);
    util.showBuy({
      name:this.getNameStr(),des:this.getDesStr(),limit,haveItemNum:this.getHaveNum(),
      price:this.getPrice(),priceDes:this.getCostDes(),havePriceNum:info.coins,
      notEnoughPriceTip:tip,buyBtnStr:lang.getText(118),orderTotal,
      checkCanBuy(n) {
        if (orderTotal(n)<=info.coins) return true;
        alert.show(tip);
        return false;
      },
      buyFunc:n=>model.storeBuy(id,n),
    });
  };
  const panel=req('RogueBuyUI').RogueBuyUI.prototype, refresh=panel.refresh;
  panel.refresh=function() {
    if (!this.data.orderTotal) return refresh.call(this);
    this.numLabel.string=String(this.num);
    this.priceLabel.string=String(this.data.orderTotal(this.num))+this.data.priceDes;
  };
  exchange.prototype.onClickRob=function() {
    const id=key();
    alert.show(lang.getText(6003640),[{flag:0,name:lang.getText(579)},{flag:1,name:lang.getText(580)}],index=>{
      if (index!==0 || !valid(id)) return;
      req('PopUpMgr').PopUpMgr.removePopUp(this.node);
      http.sendRequest('User.rogueRobStore',{localShopKey:id});
    });
  };
  exchange.prototype.onClickChargeBtn=function() {
    const id=key(), offer=model.exSilverData;
    if (!offer || model.isRobbed) return;
    const amount=req('CFMgr').getItem(offer.id,'rogue_store').item[1];
    alert.show(lang.getText(6003654).replace('[1]',offer.costNum).replace('[2]',amount),
      [{name:lang.getText(332),flag:0},{name:lang.getText(333),flag:1}],index=>{
        if (index!==0 || !valid(id)) return;
        if (req('RoleBaseInfo').RoleBaseInfo.gold>=offer.costNum) model.storeBuy(offer.id,1);
        else req('StoreModel').StoreModel.openChargeList();
      });
  };
}
