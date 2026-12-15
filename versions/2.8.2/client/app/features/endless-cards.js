export const bookStars = star => Number.isSafeInteger(star) && star>0 ? star+'星' : '';

export function bookDetail(run,offer) {
  const held=run.skills.find(row=>row.id===offer.id);
  const upgrade=globalThis.MapleEndlessRules.bookUpgrade(held?.counts,offer.star);
  return offer.level+'级'+(upgrade ? '　合成至'+bookStars(upgrade.to)+'，另赠秘籍' :
    held ? '　已习得'+bookStars(held.star) : '　尚未习得');
}

export function cardArt(card,offer) {
  const book=offer.kind==='book';
  const tier=book ? (offer.star>=5 ? 3 : offer.star>=4 ? 2 : 1) : offer.star;
  const path='ui/rogue/'+(book ? 'book' : 'poem')+([1,2,3].includes(tier) ? tier : 1);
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
  if (!book) return;
  const node=new cc.Node('Stars');
  strip.addChild(node);
  const text=node.addComponent(cc.Label);
  text.horizontalAlign=cc.Label.HorizontalAlign.CENTER;
  text.verticalAlign=cc.Label.VerticalAlign.CENTER;
  text.overflow=cc.Label.Overflow.SHRINK;
  text.fontSize=24;
  text.lineHeight=28;
  node.color=cc.Color.BLACK;
  node.setContentSize(144,30);
  text.string=bookStars(offer.star);
}
