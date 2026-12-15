import {cardArt,bookDetail} from './endless-cards.js';

// Bind a private RogueRewardUI instance before it enters the active hierarchy.
// The native prefab supplies the card templates, textures, title and controls.
export function setupEndlessLoot(req, node, p, run) {
  const base = req('UIComponent').UIComponent.prototype;
  const view = node.getComponent('RogueRewardUI');
  const find = (parent,path) => cc.find(path,parent);
  const label = (parent,path) => find(parent,path).getComponent(cc.Label);
  const offers = run.chests[0];
  const enabled = !p.busy && !p.needsRefresh;
  const cooldown = Math.max(0,(p.lootReadyAt || 0)-Date.now());

  function local(component) {
    component.prefabName = null;
    component.addEventListeners = component.removeEventListeners = () => {};
  }
  function submit(action, fields) {
    if (!enabled || p.busy || p.state.run!==run || !cc.isValid(node,true)) return;
    // A double tap must not select a second, newly revealed boss chest.
    if (run.chests.length>1) p.lootReadyAt=Date.now()+300;
    return p.act(action, fields);
  }
  function bind(buttonNode, callback, interactable = true) {
    const button = buttonNode.getComponent(cc.Button);
    button.clickEvents = [];
    button.interactable = interactable && !cooldown;
    if (interactable && cooldown) view.scheduleOnce(()=>{
      if (p.state.run===run && cc.isValid(button,true)) button.interactable=true;
    },cooldown/1000);
    buttonNode.on('click',() => { if (button.interactable) callback(); });
  }
  function createCard(offer,index) {
    const book = offer.kind === 'book';
    const item = cc.instantiate(book ? view.bookItem : view.treasureItem);
    const card = item.getComponent(book ? 'RogueBookReward' : 'RogueTreasureReward');
    local(card);
    card.onLoad = function () {
      base.onLoad.call(this);
      this.select.active = false;
      this.bg.name = 'EndlessClaim_' + index;
      const title = label(item,'titleBg/name');
      title.overflow = cc.Label.Overflow.SHRINK;
      title.enableWrapText = false;
      title.string = offer.name;
      const detail = label(item,'des');
      detail.enableWrapText = true;
      detail.overflow = cc.Label.Overflow.SHRINK;
      detail.node.setContentSize(detail.node.width,132);
      cardArt(this,offer);
      if (book) {
        find(item,'statusBg').active = find(item,'status').active = false;
        this.setSpriteFrame(this.skillType,'ui/rogue/skill' + offer.type);
        detail.string = bookDetail(run,offer);
      } else {
        title.node.color=req('RogueUtil').RogueUtil.getColor(offer.star);
        if (offer.star===3) {
          const outline=title.node.getComponent(cc.LabelOutline) || title.node.addComponent(cc.LabelOutline);
          outline.color=cc.color(84,53,20);
          outline.width=1;
        }
        const suit = label(item,'suitStatus');
        suit.node.getComponent(cc.Button).enabled = false;
        suit.node.active = !!offer.suit;
        if (offer.suit) {
          const {name,owned,total,activates} = offer.suit;
          suit.overflow = cc.Label.Overflow.SHRINK;
          suit.string = name + ' ' + owned + '/' + total + (owned+1 === total ? ' 可集齐' : activates ? ' 可激活' : '');
        }
        const held=run.treasures.find(owned=>owned.id===offer.id);
        this.obtained.active = false;
        detail.string = (held && offer.kind!=='path' ? '持有 '+held.count+' → '+(held.count+1)+' 件　' : '') + (offer.description || '') +
          (offer.suit?.description ? '\n' + offer.suit.description : '');
      }
      bind(this.bg,() => submit('claim',{index}),enabled);
    };
    // The original slot reserves space below the 184-unit card for controls.
    if (offers.length>=4) item.height=204;
    item.active = true;
    view.layout.addChild(item);
  }
  local(view);
  const {silver,yuanbao}=run.chestBonus;
  const extras=[silver && silver + ' 银两', yuanbao && yuanbao + ' 元宝'].filter(Boolean);
  // Templates stay inactive inside this page and are destroyed with it.
  view.bookItem.active = view.treasureItem.active = false;
  view.onDestroy = base.onDestroy;
  view.onLoad = function () {
    base.onLoad.call(this);
    this.btnTip.active = this.addIcon.active = this.useGoldNode.active = false;
    for (const path of ['goldBg','addNum','btnChange/free','btnChange/useItem'])
      find(node,'UINode/' + path).active = false;
    label(node,'UINode/titleback/title').string = '宝箱奖励';
    const caption = label(node,'UINode/again');
    caption.string = [run.chests.length>1 ? '余 '+run.chests.length+' 箱' : '', offers.length>1 ? offers.length+' 选 1' : '', '点选即得',
      extras.length ? '另得 ' + extras.join('、') : ''].filter(Boolean).join('  ·  ');
    caption.node.active = true;
    caption.overflow = cc.Label.Overflow.SHRINK;
    caption.node.setContentSize(630,48);
    find(node,'UINode/btnRole').active=false;
    this.btnChange.name = 'LocalEndlessSkip';
    const dock=this.btnChange.getComponent(cc.Widget);
    if (dock) {
      dock.isAlignLeft=dock.isAlignRight=false;
      dock.isAlignHorizontalCenter=true;
      dock.horizontalCenter=0;
    }
    this.btnChange.x=0;
    const skip = label(this.btnChange,'label');
    skip.string = '跳过此箱';
    skip.node.x = 0;
    bind(this.btnBack,p.back);
    bind(this.btnChange,() => submit('skip'),enabled);
    offers.forEach(createCard);
    const size = cc.view.getVisibleSize();
    const layout = this.layout.getComponent(cc.Layout);
    if (offers.length>=4) layout.spacingY=12;
    layout.updateLayout();
    const available = size.height - 241 - Math.max(170,size.height * .16);
    this.layout.scale = Math.min(1,(size.width-20)/this.layout.width,available/this.layout.height);
  };
  node.addComponent(cc.BlockInputEvents);
}
