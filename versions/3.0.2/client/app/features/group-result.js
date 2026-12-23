// Regular dungeon mobs have no boss illustration in the original settlement table.
export function setGroupResult(panel, result, req, awards = {}, model) {
  const totals=new Map();
  function add(id,count){
    if(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(count)&&count>0)
      totals.set(id,(totals.get(id)||0)+count);
  }
  for(const [id,count] of Object.entries(awards.rewardArray||{}))add(Number(id),count);
  for(const [id,row] of Object.entries(awards.equipObj||{})){
    if(row[0]===1)add(Number(id),row[1]);
    if(row[0]===2)add(row[1],1);
  }
  const items=Array.from(totals,([ItemID,ItemCount])=>({ItemID,ItemCount}));
  if(model)model.rewardItem=items;
  if (result.isSingle) {
    panel.setElitSingleResult(result);
    panel.setRewards({ rewards: awards.rewardArray||{}, equips: awards.equipObj||{} });
    panel.noRwdNode.active = !items.length;
    return;
  }
  const config = req("CFMgr"), lang = req("LangMgr");
  if (!config.getItem(result.npcID, "settlement")) {
    // BossResultFailUI also unconditionally dereferences settlement.type.
    // No boss picture exists for ordinary enemies such as NPC 13067.
    const hideBoss=function(){
      this.bossImg.active=false;
      for(const node of this.bossNodeAy||[])node.active=false;
    };
    if(!result.win)panel.showFailPicture=function(){
      hideBoss.call(this);
      for(const node of this.standNodeAy||[])node.active=false;
    };
    panel.showResultUI = function (dead, standing) {
      for (let i = 0; i < dead.length; i++)
        this.setSpriteFrame(this.deadImgAy[i], "ui/BattleResult/FUBENwin/copy_fall_0" + (i + 1));
      for (let i = 0; i < standing.length; i++) {
        const sex = standing[i].sex > 0 ? "woman" : "man";
        this.setSpriteFrame(this.standImgAy[i], "ui/BattleResult/FUBENwin/copy_" + sex + "_0" + (i + 1));
      }
      hideBoss.call(this);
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
