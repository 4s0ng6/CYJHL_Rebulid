// Bind each purchase to the stock count and campaign phase displayed to the player.
export function installSpringSword(req){
  const http=req('NetMgr').NetMgr.http,h=req('HttpConst3').HttpConst3;
  const gift=req('SpringSwordGiftUI').default.prototype,box=req('SpringSwordBoxUI').default.prototype;
  gift.reqBuyGift=function(id,num){
    if(!this.parent.checkTip())http.sendRequest(h.BUY_SPRING_SWORD_GIFT,{id,num,localBought:this.getBuyNum(id),localPhase:this.parent.curType});
  };
  box.reqExchangeReward=function(id,num){
    if(!this.parent.checkTip())http.sendRequest(h.EXCHANGE_SPRING_SWORD_REWARD,{id,num,localBought:this.getExNum(id),localPhase:this.parent.curType});
  };
  req('SpringSwordTaskUI').default.prototype.reqReceiveAwards=function(id){
    if(!this.parent.checkTip())http.sendRequest(h.SPRING_SWORD_TASK_AWARDS,{id,localPhase:this.parent.curType});
  };
}
