// EnlargePlayer animates the whole NPC, including its status bar. Keep the
// gauge at its normal screen size while the speaker and bubble enlarge.
export function installGroupDialogue({req,S}) {
  const proto=req('EnlargePlayer').EnlargePlayer.prototype,play=proto.play;
  proto.play=async function(actor,plot) {
    if(!actor.statusContainer||!actor.btPanel||actor.btPanel!==S.group?.mgr?.battleUI)return play.call(this,actor,plot);
    const node=actor.node,bar=actor.statusContainer;
    const startX=node.scaleX,startY=node.scaleY,barX=bar.scaleX,barY=bar.scaleY;
    const keepSize=()=>bar.setScale(barX*startX/node.scaleX,barY*startY/node.scaleY);
    const changed=cc.Node.EventType.SCALE_CHANGED;
    node.on(changed,keepSize);
    try {
      return await play.call(this,actor,plot);
    } finally {
      if(cc.isValid(node,true))node.off(changed,keepSize);
      if(cc.isValid(bar,true))bar.setScale(barX,barY);
    }
  };
}
