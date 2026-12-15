export function installShop({req,S,rpc,initNative}) {
  if (S.localShopInstalled) return;
  S.localShopInstalled = true;
  const shop = req('StoreModel').StoreModel, base = req('RoleBaseInfo').RoleBaseInfo;
  const messages = req('MessageCenter').MessageCenter, events = req('EvName').EvName;
  const show = text => req('Alert').default.show(text);
  let pending = null, generation = 0, loadedRevision = -1, ignoreNotes = false, serial = 0;
  const displayed = new Map();
  const queryScope = new Map([['User.GetMarketList','market'],['User.GetPayShowData','recharge'],
    ['User.GetIosPayShowData','recharge'],['User.getNewGiftPermanent','gift'],['User.getGiftPermanent','gift'],
    ['User.getSpringGiftPermanent','spring'],['User.getAnniversaryPassGift','anniversary'],
    ['User.getServerGiftData','servergift'],['User.getCRLActivityData','newcomer'],['User.passCardData','pass'],
    ['User.getPaySginData','timed']]);
  const prefix = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const unchanged = order => pending === order && order.generation === generation &&
    order.session === S.sessionGeneration && order.roleID === base.roleID;
  const dispatch = messages.dispatch;
  messages.dispatch = function(name,data,...args) {
    if (queryScope.has(name) && data?.eRet === 1 && Number.isSafeInteger(data.localShopRevision))
      displayed.set(queryScope.get(name),data.localShopRevision);
    if (name === 'localShopStart') {
      ignoreNotes = !pending || pending.order !== data.order || !unchanged(pending);
      if (ignoreNotes && Number(data.roleID) === Number(base.roleID) && data.revision > loadedRevision) {
        S.ready = false; S.conflict = true;
        show('商城交易已入账，请重新读档同步库存。');
      }
      return;
    }
    if (name === 'localShopEnd') { ignoreNotes = false; return; }
    if (ignoreNotes && ['eco','ivch','eqch','attrch','achievement'].includes(name)) return;
    return dispatch.call(this,name,data,...args);
  };
  const login = req('LoginModel').loginModel, load = login.loadGame;
  login.loadGame = function(data) {
    generation++; pending = null; ignoreNotes = false; displayed.clear();
    loadedRevision = data?.localRevision ?? data?.revision ?? -1;
    return load.apply(this,arguments);
  };
  const reward = data => {
    if (!data.localReplay && Object.keys(data.rewardArray || {}).length)
      req('StoryDialogMgr').default.addShowRewardUI1(data.rewardArray,0,{});
  };
  async function purchase(scope,id,num=1,coupon=0) {
    if (pending && unchanged(pending)) return;
    const order = {order:prefix+'-'+(++serial).toString(36),roleID:base.roleID,session:S.sessionGeneration,generation};
    pending = order;
    let submitted = false;
    try {
      const pageScope = scope === 'servergift-box' ? 'servergift' : scope.startsWith('pass-') ? 'pass' : scope;
      const expected = displayed.get(pageScope) ?? (await rpc('getLocalShopRevision',{roleID:order.roleID},{background:true})).localShopRevision;
      if (!unchanged(order)) return;
      submitted = true;
      const data = await rpc('completeLocalPurchase',{scope,id,num,coupon,roleID:order.roleID,order:order.order,
        expected},{accept:[0,1]});
      if (!unchanged(order)) return;
      if (data.eRet !== 1) { show(data.message || '购买失败'); return; }
      displayed.set(pageScope,data.localShopRevision);
      if (data.localReplay) return;
      if (data.endMonthCardTime !== undefined) base.setVipTime(data.endMonthCardTime);
      if (data.hanyusuiTime !== undefined) req('NonBattleBuffModel').NonBattleBuffModel.setBufferTotalTime(data.hanyusuiTime);
      if (data.teleport) base.teleport = 1;
      if (data.buyTimes !== undefined) shop.buyTimes = req('RoleOtherInfo').RoleOtherInfo.buyTimes = data.buyTimes;
      if (scope === 'spring') req('FireModel').FireModel.onbuyGift(null,data);
      else if (scope.startsWith('pass-')) {
        const pass=req('HalloweenModel').HalloweenModel;
        if (scope==='pass-points') pass.onBuyActivityNum(null,data);
        else if (scope==='pass-tier') pass.onBuyInvitationCard(null,data);
        else pass.onGetPassCardReward(null,data);
      }
      else if (scope === 'servergift' || scope === 'servergift-box') {
        const model=req('TreasuresfromModel').TreasuresfromModel;
        if (scope==='servergift') model.onBuySuccessCallBack(null,data); else model.onGetRewardCallback(null,data);
      }
      else {
        reward(data);
        if (!data.rewardArray) show(req('LangMgr').getText(7297));
        if (data.giftData) messages.dispatch(events.REFRESH_GIFT_DATA,data);
      }
      messages.dispatch(events.BUY_MARKET_ITEM_EVENT,{});
      messages.dispatch(events.SHOP_BUY_ITEM,{});
      if (scope === 'recharge') {
        const page = shop.chargeShopUI?.getComponent('ChargeShopUI');
        if (page?.selectType === 2) shop.reqOnStoreList({back:page.backType});
      }
      if (scope === 'newcomer') req('ActiveModel').ActiveModel.reqNewRolePay();
    } catch (error) {
      if (!unchanged(order)) return;
      if (submitted) { S.ready = false; S.conflict = true; }
      show(submitted ? '商城交易结果待确认，请重新读档。' : error.message);
    } finally { if (pending===order) pending=null; }
  }
  // The browser version normally skips this request before calling its payment
  // SDK. Keep the original ShopArray callback, list, sprites and currency notes.
  let directPage = null;
  shop.reqOnStoreList = function(options) {
    if (directPage) {
      const page=directPage;
      page.scheduleOnce(()=>page.data.type===12 ? req('TreasuresfromModel').TreasuresfromModel.reqTreasuresData()
        : page.openBuyGoldEvent(null,page.data));
      return;
    }
    this.objData = {back:options?.back ?? 1};
    req('NetMgr').NetMgr.http.sendRequest(req('HttpConst').HttpConst.GET_PAY_SHOW_DATA,{roleID:base.roleID});
  };
  shop.buyItem = id => purchase('recharge',id);
  shop.reqBuyItem = (id,num) => purchase('market',Number(id),Number(num));
  shop.reqBuyGiftPermanent = (id,coupon=0,num=1) => purchase('gift',Number(id),Number(num),Number(coupon));
  shop.reqBuyAnnPassGift = id => purchase('anniversary',Number(id));
  const pass = req('HalloweenModel').HalloweenModel;
  pass.reqBuyActivityScore = n => purchase('pass-points',0,Number(n));
  pass.reqUpGradeCard = tier => purchase('pass-tier',Number(tier));
  pass.reqGetInviteReward = id => purchase('pass-claim',Number(id));
  initNative(pass);
  const charge = req('ChargeShopUI').ChargeShopUI.prototype, tile = charge.onTapEnterShop;
  const onLoad=charge.onLoad;
  charge.onLoad=function() {
    directPage=[6,12].includes(this.data?.type) ? this : null;
    try { return onLoad.apply(this,arguments); } finally { directPage=null; }
  };
  charge.onTapEnterShop = function(row) {
    if (row.shopType===6) return this.openBuyGoldEvent(null,{type:6,back:0});
    return tile.apply(this,arguments);
  };
  const openStore = shop.reqStoreList;
  shop.reqStoreList = function(options) {
    const screen=this.chargeShopUI?.getComponent('ChargeShopUI');
    if (screen) {
      if (options?.type===6) return screen.openBuyGoldEvent(null,options);
      if (options?.type===7) return this.reqDayGiftList(options);
      if (options?.type===11) return this.reqAnnPassGiftShop(options);
      if (options?.type===12) return req('TreasuresfromModel').TreasuresfromModel.reqTreasuresData();
    }
    return openStore.apply(this,arguments);
  };
  req('FireModel').FireModel.buyGift = id => purchase('spring',Number(id));
  const treasures = req('TreasuresfromModel').TreasuresfromModel;
  treasures.reqBuyServerGift = id => purchase('servergift',Number(id));
  treasures.reqGetReward = (id,index) => purchase('servergift-box',Number(id),Number(index));
  initNative(treasures);
  const active = req('ActiveModel').ActiveModel;
  shop.openTimedGifts = () => active.reqLimitPayData();
  const timedPage=req('RechargeGiftUI').RechargeGiftUI.prototype, startGift=timedPage.start, clickGift=timedPage.onClick;
  timedPage.moveLocalOffer=function(step) {
    const offers=this.data.localOffers;
    this.localOfferIndex=(this.localOfferIndex+step+offers.length)%offers.length;
    const gift=offers[this.localOfferIndex], lang=req('LangMgr');
    const lines=String(lang.getText(gift.des)).split(/\r?\n/);
    // The original 128-yuan offer gives its amount on the second line.
    const description=lines.slice(0,gift.id===1?2:1).join('\n').replace(/^\d+\/\d+\s*~\s*\d+\/\d+,?\s*/,'');
    this.info.getComponent(cc.Label).string=lang.getText(gift.nameID)+'  ¥'+gift.money+'\n'+description;
    const buy=this.getPathByNode('Bg/Sprite/button1');
    buy.getComponent(cc.Button).interactable=!gift.sold;
    if (gift.sold) this.info.getComponent(cc.Label).string+='\n本期已购买';
  };
  timedPage.start=function() {
    startGift.apply(this,arguments);
    if (!this.data?.localOffers) return;
    this.localOfferIndex=this.data.localOffers.findIndex(gift=>gift.id===this.data.id);
    this.moveLocalOffer(0);
    for (const [label,step] of [['‹ 上一份',-1],['下一份 ›',1]]) {
      const button=new cc.Node('ChangeOffer');this.title.parent.addChild(button);
      button.setPosition(this.title.x+step*155,this.title.y);
      button.color=cc.color(95,64,43);const text=button.addComponent(cc.Label);
      text.fontSize=24;text.lineHeight=32;text.string=label;
      button.addComponent(cc.Button);button.on('click',()=>this.moveLocalOffer(step),this);
    }
  };
  timedPage.onClick=function(event) {
    if (Number(event.node.tag1)!==0 || !this.data?.localOffers) return clickGift.apply(this,arguments);
    const gift=this.data.localOffers[this.localOfferIndex];
    if (!gift || gift.sold) return;
    purchase('timed',gift.id);
    req('PopUpMgr').PopUpMgr.removePopUp(this.node);
  };
  active.reqNewRoleGetPayData = active.reqNewRolePayReward = id => purchase('newcomer',Number(id));
  initNative(shop);
}
