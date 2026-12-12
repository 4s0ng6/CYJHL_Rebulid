// Regular dungeon mobs have no boss illustration in the original settlement table.
export function setGroupResult(panel, result, req, awards = {}) {
  const items=Object.entries(awards.rewardArray||{}).map(([id,count])=>({ItemID:Number(id),ItemCount:count}));
  if (result.isSingle) {
    panel.setElitSingleResult(result);
    panel.setRewards({ rewards: awards.rewardArray||{}, equips: awards.equipObj||{} });
    panel.noRwdNode.active = !items.length&&!Object.keys(awards.equipObj||{}).length;
    return;
  }
  const config = req("CFMgr"), lang = req("LangMgr");
  if (result.win && !config.getItem(result.npcID, "settlement")) {
    panel.showResultUI = function (dead, standing) {
      for (let i = 0; i < dead.length; i++)
        this.setSpriteFrame(this.deadImgAy[i], "ui/BattleResult/FUBENwin/copy_fall_0" + (i + 1));
      for (let i = 0; i < standing.length; i++) {
        const sex = standing[i].sex > 0 ? "woman" : "man";
        this.setSpriteFrame(this.standImgAy[i], "ui/BattleResult/FUBENwin/copy_" + sex + "_0" + (i + 1));
      }
      this.bossImg.active = false;
      for (const node of this.bossNodeAy) node.active = false;
      if (this.bossName)
        this.bossName.string = lang.getText(config.getItem(result.npcID, "npc").NpcName);
    };
  }
  panel.setResultData(result);
  if (result.win) {
    if (result.roll) panel.showRewardUI(items);
    else panel.setResult(items);
    const rewards = cc.find("Bg/resultNode/winNode/GETItem", panel.node);
    if (rewards) rewards.active = !!items.length;
  }
}
