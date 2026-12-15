// The report uses proportional offsets and the rewards use bottom insets.
// On short displays reclaim the blank footer and shorten only the picture.
// Keep the original distances between text lines, including after a resize.
function fitReport(panel) {
  const bg=cc.find('Bg',panel.node);
  const widget=(name,root=bg)=>cc.find(name,root).getComponent(cc.Widget);
  const title=widget('labelTitle'), titleTop=.5-title.verticalCenter;
  const stats=['label1','label2','label3','opp','turn','dmg'].map(name=>{
    const w=widget(name);
    return [w,w.verticalCenter+.5];
  });
  const footer=[widget('line2'),widget('GETItem/getItem',panel.winNode),widget('GETItem/sprite',panel.winNode)]
    .map(w=>[w,w.bottom]);
  const picture=cc.find('resultPic',bg), art=picture.getComponent(cc.Widget);
  const scale=picture.scale, bottom=art.bottom;
  const fit=()=>{
    const {height}=cc.view.getVisibleSize();
    const full=Math.max(height,1280), missing=full-height;
    const shift=Math.min(128,missing*.4);
    title.verticalCenter=.5-titleTop*full/height;
    for (const [w,ratio] of stats) w.verticalCenter=(full*ratio-shift)/height-.5;
    for (const [w,inset] of footer) w.bottom=inset-shift;
    art.bottom=(full*bottom-shift)/height;
    picture.scale=Math.max(0,scale-(missing-shift)/picture.height);
  };
  fit();
  panel.node.on(cc.Node.EventType.SIZE_CHANGED,fit);
}

// Keep the original reward grid and its top widget. Anchor it before adding
// labels so extra rows can grow only downwards, away from the heading.
function showRewards(panel,drops) {
  const container=panel.rewardContainer;
  const grid=container.getComponent(cc.Layout);
  container.anchorY=1;
  if (drops.silver) panel.setRewards({rewards:{4001:drops.silver}});
  const rewards={};
  for (const row of [...drops.items,...drops.equipment]) rewards[row.id]=(rewards[row.id] || 0)+row.count;
  panel.setRewards({rewards});
  panel.noRwdNode.active=!container.childrenCount;
  if (!container.childrenCount) return;
  const frame=container.parent, cell=container.width/2, gap=grid.spacingX/2;
  const needed=[0,0];
  const entries=container.children.map((row,i)=>{
    const text=row.getComponent(cc.Label);
    text.enableWrapText=false;
    text.horizontalAlign=cc.Label.HorizontalAlign.LEFT;
    text.verticalAlign=cc.Label.VerticalAlign.CENTER;
    text._forceUpdateRenderData();
    const width=Math.ceil(row.width);
    needed[i%2]=Math.max(needed[i%2],width);
    return {row,text,width};
  });
  const fit=()=>{
    const available=Math.floor(frame.width);
    if (available<1) return;
    // Keep two columns by sharing unused space before reducing the gap.
    // Only a pair that cannot fit at native size needs the full row.
    const space=available-needed[0]-needed[1];
    const widths=[];
    if (space>=16) {
      grid.spacingX=Math.min(gap,space);
      const total=Math.min(available-grid.spacingX,2*Math.max(cell,...needed));
      const left=Math.max(needed[0],Math.min(Math.floor(total/2),total-needed[1]));
      widths.push(left,total-left);
      container.width=total+grid.spacingX;
    } else {
      widths.push(available);
      container.width=available;
    }
    entries.forEach(({row,text,width},i)=>{
      const column=widths[i%widths.length], wrap=width>column;
      text.enableWrapText=wrap;
      text.overflow=wrap ? cc.Label.Overflow.RESIZE_HEIGHT : cc.Label.Overflow.CLAMP;
      row.setContentSize(column,44);
      if (wrap) text._forceUpdateRenderData();
    });
    grid.updateLayout();
  };
  fit();
  frame.on(cc.Node.EventType.SIZE_CHANGED,fit);
}

// The original single-fight result prefab supplies both evaluations, the
// damage percentage, the round counter and the native reward list renderer.
export async function showEndlessResult({req, fight, outcome, owns, finish}) {
  const bundle = req('BundleMgr').default.prefabs;
  const prefab = await new Promise((resolve,reject) => bundle.load('BattleResultUI/normalBattle',cc.Prefab,
    (error,asset) => error || !asset ? reject(error || Error('无法加载战斗结算界面')) : resolve(asset)));
  if (!owns(fight)) return;
  const bs = fight.manager.bs;
  const measured = outcome.win ? bs.entityA : bs.entityB;
  const dmgPct = (100 * Math.max(0, measured.totalDmgReceived / Math.max(1,measured.initialHpLimit))).toFixed(2);
  const node = cc.instantiate(prefab);
  const panel = node.getComponent('BattleResultMediator');
  const base = req('UIComponent').UIComponent.prototype;
  panel.prefabName = null;
  panel.addEventListeners = panel.removeEventListeners = () => {};
  // Normal-world result listeners can kill the NPC, start another battle,
  // share a recording or write to the partner model. Bind this copy locally.
  panel.onLoad = function () {
    base.onLoad.call(this);
    fitReport(this);
    this.opponentName = this.getPathByNode('Bg/opp').getComponent(cc.Label);
    this.winNodeBtn = cc.find('buttons/button',this.winNode);
    this.winNodeBtn3 = cc.find('buttons/button3',this.winNode);
    this.failNodeBtn2 = cc.find('buttons/button2',this.failNode);
    this.setElitSingleResult({npcID:fight.npcID, win:outcome.win, esc:!!bs.esced,
      rounds:outcome.turn - 1, dmgPct});
    this.opponentName.string = outcome.npcName;
    for (const section of [this.winNode,this.winNode2,this.failNode]) cc.find('buttons',section).active = false;
    if (outcome.drops) showRewards(this,outcome.drops);
    this.node.once(cc.Node.EventType.TOUCH_END, event => {
      event.stopPropagation();
      if (owns(fight)) finish();
    });
  };
  prefab.addRef();
  panel.onDestroy = function () {
    if (this.spriteFrame && this.sprite.spriteFrame === this.spriteFrame) this.spriteFrame.decRef();
    base.onDestroy.call(this);
    prefab.decRef();
  };
  fight.resultNode = node;
  req('PopUpMgr').PopUpMgr.addPopUp(node, req('LayerMgr').LayerMgr.popUpLayer);
}
