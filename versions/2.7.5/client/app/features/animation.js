import {installSeriousAnimation} from './serious-animation.js';

export function installAnimation({req}){
 installSeriousAnimation({req});
 const {BattleActor}=req('BattleActor'),play=BattleActor.prototype.playAnim;
 BattleActor.prototype.playAnim=function(name,reset=true,loop=false,wait=true){
  if(wait&&!loop&&!this.skeleton.skeletonData.getRuntimeData().findAnimation(name)){this.adjustPosition();this.idle();return Promise.resolve();}
  return play.apply(this,arguments);
 };
 const {B1v1Base}=req('B1v1Base'),init=B1v1Base.prototype.initBattleSystem;
 B1v1Base.prototype.initBattleSystem=async function(){try{return await init.apply(this,arguments);}catch(error){req('UIMgr').uiMgr.hideNetworkUI();req('BattleMgr').BattleMgr.cleanup();req('Alert').default.show('战斗资源加载失败，请重新进入战斗');throw error;}};
}
