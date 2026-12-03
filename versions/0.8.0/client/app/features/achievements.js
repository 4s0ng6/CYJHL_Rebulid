// Reuse the game's receiveBtn prefab, reward protocol and reward display.
const installed=new WeakSet();
export function installAchievements({req,S,rpc}){
  const front=req('AFrontUI').default.prototype;
  if(installed.has(front))return;installed.add(front);
  const model=req('AchievementModel').AchievementModel,MC=req('MessageCenter').MessageCenter;
  const cf=req('CFMgr');
  const identity=()=>[S.sessionGeneration,S.sessionID,S.roleID,S.serverID].join(':');
  const busy=()=>S.claimingAchievements?.identity===identity();
  const ready=()=>model.awardIds.length>0||Object.values(cf.getTable('achieve_rate')).some(row=>model.getPoints(row.group)>=row.points&&!model.rateIds.includes(row.id)&&row.item!=='0');
  function refresh(ui){if(ui.localReceiveAll){ui.localReceiveAll.active=ready();ui.localReceiveAll.getComponent(cc.Button).interactable=!busy();}}
  async function claim(){
    if(busy())return;const request={identity:identity()};S.claimingAchievements=request;refresh(this);
    try{
      const result=await rpc('receiveAchieveReward',{all:true});
      if(request.identity!==identity())return;
      if(result.rateIds?.length)MC.dispatch(req('HttpConst').HttpConst.RECEIVE_ACHIEVE_RATE_REWARD,{eRet:1,rateIds:result.rateIds,rewardArray:{}});
    }catch(error){if(request.identity===identity())req('Alert').default.show(error.message);}
    finally{if(S.claimingAchievements===request)delete S.claimingAchievements;if(cc.isValid(this.node))refresh(this);}
  }
  const load=front.onLoad,tips=front.updateTips;
  front.updateTips=function(){const result=tips.apply(this,arguments);refresh(this);return result;};
  front.onLoad=function(){
    const result=load.apply(this,arguments),ui=this;
    req('BundleMgr').default.prefabs.load('network/achievement/AGroupUI',cc.Prefab,(error,prefab)=>{
      if(error||!cc.isValid(ui.node))return;
      const template=cc.instantiate(prefab),source=template.getChildByName('receiveBtn');
      if(!source){template.destroy();return;}
      const button=cc.instantiate(source);template.destroy();button.name='receiveAll';
      const parent=ui.getPathByNode('UINode');parent.addChild(button);
      ui.viewMap.set('UINode/receiveAll',button);ui.traverseNode(button,'UINode/receiveAll/');
      button.setPosition(0,-parent.height/2+button.height/2+12);
      const scroll=ui.getPathByNode('UINode/scrollview'),reserve=button.height+24;
      const widget=scroll.getComponent(cc.Widget);
      if(widget?.isAlignBottom){widget.bottom+=reserve;widget.updateAlignment();}
      else{scroll.y+=(1-scroll.anchorY)*reserve;scroll.height=Math.max(1,scroll.height-reserve);}
      button.getComponent(cc.Button).clickEvents=[];ui.localReceiveAll=button;
      ui.addButtonListen(button,ui,claim);refresh(ui);
    });
    return result;
  };
}
