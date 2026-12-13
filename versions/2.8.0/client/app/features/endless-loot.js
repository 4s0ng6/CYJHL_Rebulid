// Bind a private RogueRewardUI instance before it enters the active hierarchy.
// The native prefab supplies the card templates, textures, title and controls.
export function setupEndlessLoot(req, node, p, run) {
  const base = req('UIComponent').UIComponent.prototype;
  const view = node.getComponent('RogueRewardUI');
  const find = (parent,path) => cc.find(path,parent);
  const label = (parent,path) => find(parent,path).getComponent(cc.Label);
  const offers = run.chests[0];
  const cards = [];
  const enabled = !p.busy && !p.needsRefresh;
  let selected = -1, submitted = false;

  function local(component) {
    component.prefabName = null;
    component.addEventListeners = component.removeEventListeners = () => {};
  }
  function submit(action, fields) {
    if (!enabled || submitted) return;
    submitted = true;
    p.act(action, fields);
  }
  function bind(buttonNode, callback, interactable = true) {
    const button = buttonNode.getComponent(cc.Button);
    button.clickEvents = [];
    button.interactable = interactable;
    buttonNode.on('click',() => { if (button.interactable) callback(); });
  }
  function choose(index) {
    if (index === selected) return submit('claim',{index});
    selected = index;
    cards.forEach((card,i) => { card.select.active = i === index; });
    view.btnRole.getComponent(cc.Button).interactable = enabled;
  }
  function cardArt(card, path, rarity, offer) {
    // book1..3 and poem1..3 are 685 x 184 original textures. They already
    // contain three, four or five stars below the icon. Sample the adjacent
    // blank paper over just that strip, preserving the icon and painted edge.
    const strip = new cc.Node('EndlessRarity');
    strip.setContentSize(148,30);
    strip.setPosition(98 - 685/2,184/2 - 151);
    card.bg.addChild(strip);
    strip.setSiblingIndex(0);
    strip.addComponent(cc.Mask);
    const paper = new cc.Node('OriginalPaper');
    paper.setContentSize(685,184);
    paper.setPosition(685/2 - 280,151 - 184/2);
    strip.addChild(paper);
    const sprite = paper.addComponent(cc.Sprite);
    sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
    card.setSpriteFrame(card.bg,path,true,frame => {
      if (frame && cc.isValid(paper,true)) sprite.spriteFrame = frame;
    });
    rarity.node.parent = strip;
    rarity.node.name = 'Stars';
    if (offer.kind === 'treasure') rarity.node.color = cc.Color.BLACK;
    rarity.node.active = true;
    rarity.node.setAnchorPoint(.5,.5);
    rarity.node.setPosition(0,0);
    rarity.node.setContentSize(144,30);
    rarity.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    rarity.verticalAlign = cc.Label.VerticalAlign.CENTER;
    rarity.overflow = cc.Label.Overflow.SHRINK;
    rarity.fontSize = 24;
    rarity.lineHeight = 28;
    rarity.string = Number.isInteger(offer.star) && offer.star >= 1 && offer.star <= (offer.kind === 'book' ? 6 : 3)
      ? '★'.repeat(offer.star) : '星级未知';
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
      title.string = offer.name;
      const detail = label(item,'des');
      detail.enableWrapText = true;
      detail.overflow = cc.Label.Overflow.SHRINK;
      detail.node.setContentSize(detail.node.width,132);
      if (book) {
        const nativeTier = offer.star >= 5 ? 3 : offer.star >= 4 ? 2 : 1;
        find(item,'statusBg').active = false;
        cardArt(this,'ui/rogue/book' + nativeTier,label(item,'status'),offer);
        this.setSpriteFrame(this.skillType,'ui/rogue/skill' + offer.type);
        detail.string = offer.grade + '\n等级 ' + offer.level;
      } else {
        // Preserve the original tier art and show the actual treasure stars.
        const tier = Number.isInteger(offer.star) && offer.star >= 1 && offer.star <= 3 ? offer.star : null;
        const stars = new cc.Node('TreasureStars').addComponent(cc.Label);
        cardArt(this,'ui/rogue/poem' + (tier || 1),stars,offer);
        if (!tier) stars.string = '品质未知';
        const suit = label(item,'suitStatus');
        suit.node.getComponent(cc.Button).enabled = false;
        suit.node.active = !!offer.suit;
        if (offer.suit) {
          const {name,owned,total,activates} = offer.suit;
          suit.overflow = cc.Label.Overflow.SHRINK;
          suit.string = name + ' ' + owned + '/' + total + (owned+1 === total ? ' 可集齐' : activates ? ' 可激活' : '');
        }
        this.obtained.active = offer.kind!=='path' && run.treasures.some(owned => owned.id === offer.id && owned.count > 0);
        detail.string = (tier ? '' : '品质未知\n') + (offer.description || '') +
          (offer.suit?.description ? '\n' + offer.suit.description : '');
      }
      bind(this.bg,() => choose(index),enabled);
    };
    cards.push(card);
    item.active = true;
    view.layout.addChild(item);
  }
  local(view);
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
    const {silver,yuanbao} = run.chestBonus;
    const extras = [silver && silver + ' 银两', yuanbao && yuanbao + ' 元宝'].filter(Boolean);
    caption.string = ['余 ' + run.chests.length + ' 箱', '任选一项',
      extras.length ? '另得 ' + extras.join('、') : ''].filter(Boolean).join('  ·  ');
    caption.node.active = true;
    caption.overflow = cc.Label.Overflow.SHRINK;
    caption.node.setContentSize(630,48);
    this.btnRole = find(node,'UINode/btnRole');
    this.btnRole.name = 'EndlessConfirmClaim';
    this.btnChange.name = 'LocalEndlessSkip';
    label(this.btnRole,'label').string = '领取';
    const skip = label(this.btnChange,'label');
    skip.string = '跳过此箱';
    skip.node.x = 0;
    bind(this.btnBack,p.back);
    bind(this.btnChange,() => submit('skip'),enabled);
    bind(this.btnRole,() => { if (selected >= 0) submit('claim',{index:selected}); },false);
    offers.forEach(createCard);
    const size = cc.view.getVisibleSize();
    const layout = this.layout.getComponent(cc.Layout);
    layout.updateLayout();
    const available = size.height - 241 - Math.max(170,size.height * .16);
    this.layout.scale = Math.min(1,(size.width-20)/this.layout.width,available/this.layout.height);
  };
  node.addComponent(cc.BlockInputEvents);
}
