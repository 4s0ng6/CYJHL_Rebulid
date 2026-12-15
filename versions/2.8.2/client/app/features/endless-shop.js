import {bookStars,bookDetail} from './endless-cards.js';

const label = (node,path) => cc.find(path,node).getComponent(cc.Label);

// Both pages are the original encounter merchant and quantity prefabs. All
// offers and prices come from the run revision displayed by this instance.
export function createEndlessShop(req, p, parent, shopPrefab, quantityPrefab) {
  const run = p.state.run, node = cc.instantiate(shopPrefab);
  const view = node.getComponent('RogueExchangeUI');
  const base = req('UIComponent').UIComponent.prototype;
  const listType = req('UISuperLayout').default;
  const navID = run.id + '/' + run.selected.id;
  if (p.shopNav?.id !== navID) p.shopNav = {id:navID,selling:false};
  const nav = p.shopNav, callbacks = new WeakMap();
  // Keep the original server indices when toolbar services are removed
  // from the virtual list, including on a restored older shelf.
  const refreshIndex=run.offers.findIndex(row=>row.kind==='refresh');
  const priority={treasure:0,rest:1,smith:2};
  const purchaseRows=run.offers.flatMap((row,index)=>index===refreshIndex ? [] : [{row,index}])
    .sort((a,b)=>(priority[a.row.kind] ?? 3)-(priority[b.row.kind] ?? 3));
  let quantityNode = null;
  function closeDialog() {
    if (!quantityNode || !cc.isValid(quantityNode,true)) return false;
    quantityNode.removeFromParent();
    quantityNode.destroy();
    quantityNode = null;
    return true;
  }
  function quantity({name,description,owned,limit,price,verb,unit=' 银两',submit,tier}) {
    if (p.busy || quantityNode || !limit) return;
    const dialog = quantityNode = cc.instantiate(quantityPrefab);
    const form = dialog.getComponent('RogueBuyUI');
    form.prefabName = null;
    form.num = 1;
    form.data = {name,des:description || '',haveItemNum:owned,limit,price,priceDes:unit,isSell:verb === '出售'};
    form.onClickBtnBuy = function () {
      if (p.busy || quantityNode !== dialog) return;
      const n = this.num;
      closeDialog();
      submit(n);
    };
    const load = form.onLoad;
    form.onLoad = function () {
      load.call(this);
      if (tier) this.nameLabel.node.color=req('RogueUtil').RogueUtil.getColor(tier);
      this.buyLabel.string = verb;
      this.canBuyNum.string = verb === '出售' ? '可售数量 ' + limit : '可选数量 ' + limit;
      this.btnBuy.name = 'EndlessConfirmTrade';
    };
    dialog.on(cc.Node.EventType.TOUCH_END,event => {
      if (!cc.find('bg',dialog).getBoundingBoxToWorld().contains(event.getLocation())) closeDialog();
    });
    dialog.addComponent(cc.BlockInputEvents);
    node.addChild(dialog);
  }
  function trade(row,index,selling) {
    const book = row.kind === 'book';
    const refresh = row.kind === 'refresh';
    const held = (book ? run.skills : row.kind === 'treasure' ? run.treasures : run.items).find(owned => owned.id === row.id);
    const owned = refresh || row.kind==='yuanbao' ? run.yuanbao : row.kind === 'smith' ? 1 : row.kind === 'equipment' ? selling ? row.remaining :
      run.equipment.filter(gear => gear.itemID === row.id).length : book ? held?.invested || 0 : held?.count || 0;
    const limit = selling ? row.remaining : Math.min(row.remaining,Math.floor(balance(row)/row.price));
    const description = selling && book ? '整门出售，累计 ' + row.invested + ' 本 × ' + row.unit + ' 银两 × 75%' +
      (row.equipped ? '。出售后将改用同类基础武学。' : '。') :
      selling && row.kind === 'equipment' ? '只出售未穿戴、未强化的同名装备。' :
      row.suit ? row.description+'\n'+row.suit.name+' '+row.suit.owned+'/'+row.suit.total+'　'+row.suit.description :
      book ? bookDetail(run,row) : row.description;
    quantity({name:row.name,description:book ? bookStars(row.star)+'　'+description : description,
      tier:row.kind==='treasure' && row.star,owned,limit,price:row.price,unit:refresh?' 元宝':' 银两',
      verb:selling?'出售':refresh?'换货':row.kind==='rest'?'休整':row.kind==='smith'?'代锻':'购买',
      submit:n => selling ? p.act('sell',{kind:row.kind,id:row.id,quantity:n}) : p.act('buy',{index,quantity:n})});
  }
  function balance(row) { return row.kind === 'refresh' ? run.yuanbao : run.silver; }
  function refresh() {
    const selling = nav.selling;
    view.buyScroll.active = !selling;
    view.sellScroll.active = selling;
    label(view.btnSwitchPage,'switchPageLabel').string = selling ? '购买' : '出售';
    const rows = selling ? run.sellOffers : purchaseRows;
    (selling ? view.sellContent : view.buyContent).getComponent(listType).total(rows.length);
  }
  view.prefabName = null;
  view.addEventListeners = view.removeEventListeners = () => {};
  view.refreshItemEvent = function (item,index) {
    // The two native lists have separate scrolling pools. A row can be
    // recycled into a new offer while the next page is already visible.
    const selling = item.parent === this.sellContent;
    const row = selling ? run.sellOffers[index] : purchaseRows[index]?.row;
    if (!selling) index=purchaseRows[index]?.index;
    item.active = !!row;
    if (!row) return;
    const id = selling ? 'EndlessSell_' + row.kind + '_' + row.id : 'EndlessBuy_' + index;
    item.name = id;
    const name = label(item,'name');
    // The native auto-sized label starts with an empty string, hence a
    // zero-width rect. Supply the full left column before enabling SHRINK.
    name.node.setContentSize(476,50);
    name.enableWrapText=false;
    name.horizontalAlign=cc.Label.HorizontalAlign.LEFT;
    name.fontSize=27;
    name.overflow = cc.Label.Overflow.SHRINK;
    name.node.color = row.kind==='treasure' ? req('RogueUtil').RogueUtil.getColor(row.star) : cc.Color.BLACK;
    name.string = row.name + (row.kind==='book' ? ' '+bookStars(row.star) : '');
    label(item,'cost').string = (selling?'售价 ':'价格 ') + row.price + ' 银两';
    label(item,'haveDes').string = selling ? '持有' : '剩余';
    label(item,'num').string = String(row.invested || row.remaining);
    cc.find('notSell',item).active = false;
    const control = item.getComponent(cc.Button);
    control.interactable = !p.busy && row.remaining > 0 && (selling || balance(row) >= row.price);
    item.opacity = control.interactable ? 255 : 140;
    if (!callbacks.has(item)) item.on('click',() => callbacks.get(item)());
    callbacks.set(item,() => { if (control.interactable) trade(row,index,selling); });
  };
  function tool(control,id,caption,top,enabled,action) {
    control.name=id;
    control.active=true;
    control.setContentSize(182,62);
    const anchor=control.getComponent(cc.Widget) || control.addComponent(cc.Widget);
    anchor.target=node;
    anchor.isAlignBottom=anchor.isAlignRight=anchor.isAlignHorizontalCenter=anchor.isAlignVerticalCenter=false;
    anchor.isAlignTop=anchor.isAlignLeft=true;
    anchor.isAbsoluteLeft=anchor.isAbsoluteTop=true;
    anchor.left=26; anchor.top=top;
    anchor.alignMode=cc.Widget.AlignMode.ON_WINDOW_RESIZE;
    anchor.updateAlignment();
    const title=label(control,'Label');
    title.overflow=cc.Label.Overflow.SHRINK;
    title.enableWrapText=false;
    title.node.setContentSize(174,50);
    title.fontSize=23;
    title.string=caption;
    const button=control.getComponent(cc.Button);
    button.clickEvents=[];
    button.interactable=enabled && !p.busy;
    control.opacity=button.interactable ? 255 : 150;
    view.addButtonListen(control,view,action);
  }
  view.onLoad = function () {
    base.onLoad.call(this);
    this.btnTip.active = this.btnChange.active = false;
    cc.find('remainTime',node).active = cc.find('UINode/silverNum/charge',node).active = false;
    label(node,'UINode/silverNum').string = String(run.silver);
    this.btnSwitchPage.name = 'EndlessShopSwitch';
    const side=this.btnSwitchPage.getComponent(cc.Widget) || this.btnSwitchPage.addComponent(cc.Widget);
    side.isAlignLeft=side.isAlignHorizontalCenter=false;
    side.isAlignRight=side.isAbsoluteRight=true;
    side.right=72;
    side.updateAlignment();
    for (const list of [this.buyScroll,this.sellScroll]) {
      const widget=list.getComponent(cc.Widget);
      widget.bottom=36;
      widget.updateAlignment();
    }
    this.btnBack.name = 'LocalEndlessSkip';
    const swap=cc.instantiate(this.btnRob), offer=run.offers[refreshIndex];
    this.btnRob.parent.addChild(swap);
    tool(swap,'EndlessShopRefresh',offer?'刷新 · '+offer.price+'元宝':'刷新已用完',98,!!offer && run.yuanbao>=offer.price,
      ()=>{if (offer) trade(offer,refreshIndex,false);});
    this.addButtonListen(this.btnBack,this,() => p.act('skip'));
    this.addButtonListen(this.btnSwitchPage,this,() => { if (!p.busy) { nav.selling = !nav.selling; refresh(); } });
    tool(this.btnRob,'LocalEndlessExchange','兑换 · '+run.yuanbao+'元宝',169,run.yuanbao>0,() => {
      const rate = globalThis.MapleEndlessRules.silverPerYuanbao;
      quantity({name:'元宝兑换银两',description:'每枚元宝可兑换 ' + rate + ' 银两。',owned:run.yuanbao,
        limit:run.yuanbao,price:rate,verb:'兑换',submit:amount => p.act('exchange',{amount})});
    });
    refresh();
  };
  view.onDestroy = base.onDestroy;
  node.addComponent(cc.BlockInputEvents);
  parent.addChild(node);
  node.setPosition(0,0);
  return {closeDialog};
}
