// The native floor starts with a single origin (23), then pairs 24–31.
// Use the narrower original column spacing for branches at the origin.
export function fitRoute(layers, reference, root, overlay, width, bottom, top) {
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (const [layer,row] of layers.entries()) {
    const a = reference.getChildByName(String(layer ? 22+layer*2 : 26));
    const b = reference.getChildByName(String(layer ? 23+layer*2 : 27));
    const centerY = layer ? (a.y+b.y)/2 : reference.getChildByName('23').y;
    for (const [i,point] of row.entries()) {
      const column = i-(row.length-1)/2;
      point.x = column*(b.x-a.x);
      point.y = centerY+(layer ? Math.max(-.5,Math.min(.5,column))*(b.y-a.y) : 0);
      for (const part of [point.stage,point.icon,point.arrow]) {
        if (!part.active) continue;
        const x = point.x+part.x, y = point.y+(part===point.arrow ? point.arrowY : part.y);
        left = Math.min(left,x-part.width*part.anchorX);
        right = Math.max(right,x+part.width*(1-part.anchorX));
        low = Math.min(low,y-part.height*part.anchorY);
        high = Math.max(high,y+part.height*(1-part.anchorY)+(part===point.arrow ? 10 : 0));
      }
    }
  }
  const scale = Math.max(.01,Math.min(1,(width-32)/(right-left),(top-bottom-32)/(high-low)));
  const cx = (left+right)/2, cy = (low+high)/2;
  for (const point of layers.flat()) {
    const x = (point.x-cx)*scale, y = (bottom+top)/2+(point.y-cy)*scale;
    const pos = root.convertToNodeSpaceAR(overlay.convertToWorldSpaceAR(cc.v2(x,y)));
    point.pin.scale = scale;
    point.pin.setPosition(pos.x,pos.y);
  }
  return scale;
}

// End-to-end vectors of the painted links inside the original trimmed frames.
const upright = {frame:'chain8',width:39,height:239,dx:-20,dy:229};
const diagonal = {frame:'chain3',width:240,height:65,dx:233,dy:56};
const degrees = angle => angle*180/Math.PI;
function child(parent,name) {
  const node = new cc.Node(name);
  parent.addChild(node);
  return node;
}
export function linkRoute(layers) {
  const links = [];
  for (let layer=0;layer<layers.length-1;layer++) {
    const row = layers[layer], next = layers[layer+1];
    for (const from of row) {
      const exits = next.filter(to=>from.entry.next.includes(to.entry.id));
      for (const [index,to] of exits.entries()) {
        const entries = row.filter(point=>point.entry.next.includes(to.entry.id));
        // Separate departures and arrivals across the stone in left-to-right
        // order, even where several native chains lead to the same island.
        links.push({from,to,outX:(index-(exits.length-1)/2)*22,
          inX:(entries.indexOf(from)-(entries.length-1)/2)*22});
      }
    }
  }
  return links;
}
export function connectRoute(view,root,link,scale) {
  const a = link.from.pin, b = link.to.pin;
  const startX = a.x+link.outX*scale, startY = a.y+61*scale;
  const dx = b.x+link.inX*scale-startX, dy = b.y+25*scale-startY;
  const direction = Math.atan2(dy,dx);
  const original = Math.abs(dx)<Math.abs(dy)*.65 ? upright : diagonal;
  const nativeLength = Math.hypot(original.dx,original.dy);
  const length = Math.hypot(dx,dy)/scale;
  const count = Math.max(1,Math.round(length/nativeLength));
  const chain = link.chain || (link.chain=child(root,'Chain'));
  chain.setPosition(startX,startY);
  chain.angle = degrees(direction);
  chain.scale = scale;
  const bend = (dx<0 ? 1 : -1)*Math.min(22,length*.06);
  const sag = t => 4*bend*t*(1-t);
  for (let i=0;i<count;i++) {
    const t = i/count, end = (i+1)/count;
    const x = length/count, y = sag(end)-sag(t);
    const section = chain.children[i] || child(chain,'Section');
    section.setPosition(length*(t+end)/2,(sag(t)+sag(end))/2);
    section.angle = degrees(Math.atan2(y,x));
    // Stretch only along the run of the chain. For longer branches add a
    // section so the individual iron rings keep their native width and pitch.
    section.scaleX = Math.hypot(x,y)/nativeLength;
    section.scaleY = dx<0 ? -1 : 1;
    const art = section.children[0] || child(section,'Iron');
    if (art.endlessChainFrame !== original.frame) {
      const sprite = art.getComponent(cc.Sprite) || art.addComponent(cc.Sprite);
      sprite.trim = true;
      sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
      art.setContentSize(original.width,original.height);
      art.angle = -degrees(Math.atan2(original.dy,original.dx));
      art.endlessChainFrame = original.frame;
      view.setSpriteFrame(art,'ui/rogue/'+original.frame);
    }
  }
  while (chain.childrenCount>count) {
    const extra = chain.children[chain.childrenCount-1];
    extra.removeFromParent();
    extra.destroy();
  }
}
