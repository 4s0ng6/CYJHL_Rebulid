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
    this.opponentName = this.getPathByNode('Bg/opp').getComponent(cc.Label);
    this.winNodeBtn = cc.find('buttons/button',this.winNode);
    this.winNodeBtn3 = cc.find('buttons/button3',this.winNode);
    this.failNodeBtn2 = cc.find('buttons/button2',this.failNode);
    this.setElitSingleResult({npcID:fight.npcID, win:outcome.win, esc:!!bs.esced,
      rounds:outcome.turn - 1, dmgPct});
    this.opponentName.string = outcome.npcName;
    for (const section of [this.winNode,this.winNode2,this.failNode]) cc.find('buttons',section).active = false;
    const drops = outcome.drops;
    if (drops) {
      const rewards = {};
      if (drops.silver) rewards[4001] = drops.silver;
      if (drops.yuanbao) rewards[8888] = drops.yuanbao;
      for (const row of [...drops.items,...drops.equipment]) rewards[row.id] = (rewards[row.id] || 0) + row.count;
      this.setRewards({rewards});
      for (const message of [drops.branchNotice,...(outcome.upgrades || []).map(name=>'情绪宝物升级　'+name)].filter(Boolean)) {
        const note = new cc.Node('EndlessEventResult');
        const label = note.addComponent(cc.Label);
        label.fontSize = 25;
        label.lineHeight = 30;
        label.string = message;
        note.color = cc.Color.BLACK;
        this.rewardContainer.addChild(note);
      }
      this.noRwdNode.active = !Object.keys(rewards).length;
    }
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
