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
  let quantityNode = null;
  function closeDialog() {
    if (!quantityNode || !cc.isValid(quantityNode,true)) return false;
    quantityNode.removeFromParent();
    quantityNode.destroy();
    quantityNode = null;
    return true;
  }
  function quantity({name,description,owned,limit,price,verb,unit=' 银两',submit}) {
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
    const owned = refresh ? run.yuanbao : row.kind === 'smith' ? 1 : row.kind === 'equipment' ? selling ? row.remaining :
      run.equipment.filter(gear => gear.itemID === row.id).length : book ? held?.invested || 0 : held?.count || 0;
    const limit = selling ? row.remaining : Math.min(row.remaining,Math.floor(balance(row)/row.price));
    const description = selling && book ? '整门出售，累计 ' + row.invested + ' 本 × ' + row.unit + ' 银两 × 75%' +
      (row.equipped ? '。出售后将改用同类基础武学。' : '。') :
      selling && row.kind === 'equipment' ? '只出售未穿戴、未强化的同名装备。' :
      row.suit ? row.description+'\n'+row.suit.name+' '+row.suit.owned+'/'+row.suit.total+'　'+row.suit.description :
      row.description || row.grade;
    quantity({name:row.name,description,owned,limit,price:row.price,unit:refresh?' 元宝':' 银两',
      verb:selling?'出售':refresh?'换货':row.kind==='rest'?'休整':row.kind==='smith'?'代锻':'购买',
      submit:n => selling ? p.act('sell',{kind:row.kind,id:row.id,quantity:n}) : p.act('buy',{index,quantity:n})});
  }
  function balance(row) { return row.kind === 'refresh' ? run.yuanbao : run.silver; }
  function refresh() {
    const selling = nav.selling;
    view.buyScroll.active = !selling;
    view.sellScroll.active = selling;
    label(view.btnSwitchPage,'switchPageLabel').string = selling ? '购买' : '出售';
    const rows = selling ? run.sellOffers : run.offers;
    (selling ? view.sellContent : view.buyContent).getComponent(listType).total(rows.length);
  }
  view.prefabName = null;
  view.addEventListeners = view.removeEventListeners = () => {};
  view.refreshItemEvent = function (item,index) {
    // The two native lists have separate scrolling pools. A row can be
    // recycled into a new offer while the next page is already visible.
    const selling = item.parent === this.sellContent;
    const row = (selling ? run.sellOffers : run.offers)[index];
    item.active = !!row;
    if (!row) return;
    const id = selling ? 'EndlessSell_' + row.kind + '_' + row.id : 'EndlessBuy_' + index;
    item.name = id;
    const name = label(item,'name');
    name.overflow = cc.Label.Overflow.SHRINK;
    name.string = row.name + (row.star ? ' ' + '★'.repeat(row.star) : '');
    label(item,'cost').string = (selling?'售价 ':'价格 ') + row.price + (row.kind==='refresh'?' 元宝':' 银两');
    label(item,'haveDes').string = selling ? '持有' : '剩余';
    label(item,'num').string = String(row.invested || row.remaining);
    cc.find('notSell',item).active = false;
    const control = item.getComponent(cc.Button);
    control.interactable = !p.busy && row.remaining > 0 && (selling || balance(row) >= row.price);
    item.opacity = control.interactable ? 255 : 140;
    if (!callbacks.has(item)) item.on('click',() => callbacks.get(item)());
    callbacks.set(item,() => { if (control.interactable) trade(row,index,selling); });
  };
  view.onLoad = function () {
    base.onLoad.call(this);
    this.btnTip.active = this.btnChange.active = false;
    cc.find('remainTime',node).active = cc.find('UINode/silverNum/charge',node).active = false;
    label(node,'UINode/silverNum').string = String(run.silver);
    this.btnSwitchPage.name = 'EndlessShopSwitch';
    this.btnBack.name = 'LocalEndlessSkip';
    this.btnRob.name = 'LocalEndlessExchange';
    label(this.btnRob,'Label').string = '兑换银两';
    this.btnRob.getComponent(cc.Button).interactable = run.yuanbao > 0 && !p.busy;
    this.addButtonListen(this.btnBack,this,() => p.act('skip'));
    this.addButtonListen(this.btnSwitchPage,this,() => { if (!p.busy) { nav.selling = !nav.selling; refresh(); } });
    this.addButtonListen(this.btnRob,this,() => {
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
