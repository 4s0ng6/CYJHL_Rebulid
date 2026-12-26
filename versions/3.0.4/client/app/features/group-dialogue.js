export function installGroupDialogue({req,S}) {
  const panels=new WeakMap();
  // BubblePanel replaces tweens with stopAllByTarget. Cocos then drops the
  // final callback that resolves the original player's promise. Observe only
  // dungeon entrances, and never cut short a paused or still-running tween.
  function finishEntrance(actor,plot,playing){
    const panel=actor.btPanel,current=panels.get(panel);
    if(!current||plot.condition!=='6:0')return playing;
    const bubble=actor.bubblePanel.node,actions=cc.director.getActionManager();
    const running=node=>cc.isValid(node,true)&&actions.getNumberOfRunningActionsInTarget(node)>0;
    let check;
    const stopped=new Promise(resolve=>{
      check=()=>{
        if(!current())return resolve();
        if(running(bubble)||(plot.type===4&&running(actor.node)))return;
        if(cc.isValid(bubble,true))bubble.active=false;
        resolve();
      };
      panel.schedule(check,0.1);
    });
    return Promise.race([playing,stopped]).finally(()=>{
      if(cc.isValid(panel,true))panel.unschedule(check);
    });
  }
  const bubble=req('BubblePlotPlayer').BubblePlotPlayer.prototype,show=bubble.play;
  bubble.play=function(actor,plot){
    return finishEntrance(actor,plot,show.call(this,actor,plot));
  };
  // EnlargePlayer animates the whole NPC, including its status bar. Keep the
  // gauge at its normal screen size while the speaker and bubble enlarge.
  const proto=req('EnlargePlayer').EnlargePlayer.prototype,play=proto.play;
  proto.play=async function(actor,plot) {
    const start=()=>finishEntrance(actor,plot,play.call(this,actor,plot));
    if(!actor.statusContainer||!actor.btPanel||actor.btPanel!==S.group?.mgr?.battleUI)return start();
    const node=actor.node,bar=actor.statusContainer;
    const startX=node.scaleX,startY=node.scaleY,barX=bar.scaleX,barY=bar.scaleY;
    const keepSize=()=>{
      if(node.scaleX&&node.scaleY&&cc.isValid(bar,true))
        bar.setScale(barX*startX/node.scaleX,barY*startY/node.scaleY);
    };
    const changed=cc.Node.EventType.SCALE_CHANGED;
    node.on(changed,keepSize);
    try {
      return await start();
    } finally {
      if(cc.isValid(node,true)){
        node.off(changed,keepSize);
        node.setScale(startX,startY);
      }
      if(cc.isValid(bar,true))bar.setScale(barX,barY);
    }
  };
  return panel=>{
    const group=S.group;
    if(!group||group.normalNPC||group.training||group.towerBattle)return;
    const current=()=>S.group===group&&!group.invalidated&&group.mgr.valid&&
      group.mgr.battleUI===panel&&cc.isValid(panel.node,true);
    panels.set(panel,current);
    bindDialogue(panel,group,req('CFMgr'),current);
  };
}

// A multiplayer line belongs to an entrance, an action or a defeat. The
// native hasPlot also visits target-only HP snapshots, and misses entrances
// on an empty opening. Keep its predicates and original PlotFactory players.
function bindDialogue(panel,group,cf,current){
  // initNextBattle replaces the Cocos panel even for a same-arena summon.
  // Count the record's rounds, not empty state updates or partner switches.
  const played=group.playedPlots??=new Map();
  function find(actor,round,match){
    if(actor?.type!==2||!actor.npcID)return null;
    for(const id of cf.getItem(actor.npcID,'npc')?.plotAI||[]){
      const row=cf.getItem(id,'showai');
      if(row?.battletype!==2||row.dialogetype!==2||!row.data||!row.condition)continue;
      const last=played.get(actor.npcID)?.get(id);
      if(last!=null&&round-last<=row.interval)continue;
      if(match(row))return row;
    }
    return null;
  }
  function remember(actor,plot,round){
    if(!played.has(actor.npcID))played.set(actor.npcID,new Map());
    played.get(actor.npcID).set(plot.id,round);
  }
  const playItems=panel.playItems,playPlot=panel.playPlot;
  panel.playItems=async function(){
    if(!current())return;
    const data=this.pData;
    // Native playItems draws the round only when it has an action, and
    // runs after these lines. A catch-up can start before the room's turn.
    if(data.entrants?.length){
      const first=data.dArr[0];
      this.setRound(first?first[1].r+1:group.last.round);
    }
    // Serial playback keeps adjacent speakers readable and prevents a
    // first skill bubble from stopping an unfinished entrance tween.
    for(const id of data.entrants||[]){
      if(!current()||this.pData!==data)return;
      const actor=this.actorDic[id];
      if(!actor||actor.hp<=0)continue;
      const plot=find(actor,0,row=>row.condition==='6:0');
      if(plot){
        remember(actor,plot,0);
        try{await this.playEndPlot(actor,plot);}
        catch(error){console.warn('首领开场对白播放失败',plot.id,error);}
      }
    }
    if(current()&&this.pData===data)return playItems.call(this);
  };
  panel.hasPlot=function(item){
    const snapshot=item[0]===6;
    if(!snapshot&&![1,2,3].includes(item[0]))return null;
    const actor=this.actorDic[item[3]];
    if(!actor||actor.hp<=0)return null;
    const round=item[1].r;
    return find(actor,round,row=>{
      // A hit can trigger HP or status dialogue on its target. It cannot
      // make the target take a turn, cast a skill or use an item.
      if(snapshot&&!/^(1|7):/.test(row.condition))return false;
      const test=condition=>{
        if(condition.startsWith('6:'))return condition!=='6:0'&&round>=Number(condition.slice(2));
        // UseItemAction carries the recipient at 4 and the item ID at 5.
        if(item[0]===3&&condition.startsWith('9:'))return Number(item[5])===Number(condition.slice(2));
        return this.checkConditon(condition,actor,item);
      };
      const terms=row.condition.split('|');
      const matches=term=>term.split(',').every(test);
      return row.limit===0?terms.every(matches):terms.some(matches);
    });
  };
  panel.playPlot=function(item,plot){
    remember(this.actorDic[item[3]],plot,item[1].r);
    return playPlot.call(this,item,plot);
  };
  panel.genEndPlotPromise=async function(){
    const data=this.pData,items=data.dArr,cast=data.transitionCast;
    if(!cast&&!items.some(item=>item[0]!==11))return;
    const round=cast?.round??items[items.length-1][1].r;
    if(cast&&current()&&!items.some(item=>item[0]===1&&item[3]===cast.actor&&item[4][0]===cast.skill)){
      const actor=this.actorDic[cast.actor];
      const plot=find(actor,round,row=>row.condition==='8:'+cast.skill);
      if(plot){
        remember(actor,plot,round);
        await this.playEndPlot(actor,plot);
      }
    }
    for(const actor of Object.values(this.actorDic)){
      if(!current()||this.pData!==data)return;
      if(actor.type!==2||actor.id===cast?.actor)continue;
      const dead=data.estats?.[actor.id]?.[0]===0;
      const suicide=dead&&items.some(item=>item[0]===7&&item[3].includes(actor.id));
      const plot=find(actor,round,row=>dead
        ?row.condition===(suicide?'11:0':'10:0')
        :this.checkEndCondition(row.condition,actor));
      if(plot){
        remember(actor,plot,round);
        await this.playEndPlot(actor,plot);
      }
    }
  };
}
