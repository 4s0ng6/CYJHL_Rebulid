export function installLotteryRebate(req,initNative){
  const book=req('TrickLotteryModel').TrickLotteryModel,rebate=req('LotteryRebateModel').LotteryRebateModel;
  const http=req('NetMgr').NetMgr.http,routes=req('HttpConst').HttpConst;
  const other=req('RoleOtherInfo').RoleOtherInfo;
  const syncBook=data=>{
    book.localBookDraw=data.localBookDraw;
    const list=(other.activityList||[]).filter(id=>id!==65);
    if(data.localRebateOpen)list.push(65);
    other.activityList=list;
  };
  const set=book.setVariable,drawn=book.onLottery;
  book.setVariable=function(data){syncBook(data);return set.apply(this,arguments);};
  book.onLottery=function(event,data){if(data.eRet===1)syncBook(data);return drawn.apply(this,arguments);};
  book.reqLottery=function(lotteryType,skillId){
    if(!this.localBookDraw)return this.reqData(this.lotteryId);
    http.sendRequest(routes.KNACK_LOTTERY,{lotteryId:this.lotteryId,lotteryType,skillId,localBookDraw:this.localBookDraw});
  };
  const get=rebate.onGetData,claimed=rebate.onReceiveReward;
  // Two previously unlocked tiers may be claimed together. Keep received
  // flags from both confirmations if the older HTTP response arrives last.
  const mergeView=(model,data)=>{
    if(data.localRebatePeriod!==model.period)return data;
    const received=new Set((model.tasks||[]).filter(row=>row.isReceive).map(row=>row.id));
    const num=Math.max(model.num,data.num),activeRewardArr=data.activeRewardArr.map(row=>
      received.has(row.id)?{...row,isReceive:true}:row);
    return {...data,num,activeRewardArr,isRewardState:activeRewardArr.some(row=>row.times<=num&&!row.isReceive)};
  };
  rebate.onGetData=function(event,data){
    if(data.eRet===1){data=mergeView(this,data);this.period=data.localRebatePeriod;this.endTime=data.endTime;this.hasCanTask=data.isRewardState;}
    return get.call(this,event,data);
  };
  rebate.receiveReward=function(id){http.sendRequest(routes.RECEIVE_LOTTERY_ACTIVE_REWARD,{id,localRebatePeriod:this.period});};
  rebate.onReceiveReward=function(event,data){
    if(data.eRet===1){
      if(data.localRebatePeriod!==this.period)return;
      data=mergeView(this,data);
      this.num=data.num;
      this.endTime=data.endTime;
    }
    return claimed.call(this,event,data);
  };
  const timer=req('TimeMgr').TimeMgr,format=req('RumorModel').RumorModel,language=req('LangMgr');
  req('LotteryRebateUI').LotteryRebateUI.prototype.update=function(){
    const seconds=Math.floor(Math.max(rebate.endTime-timer.getSTimestamp(),0)/1000);
    this.remainTime.string=language.getText(6000553)+format.showSecond2DayTime(seconds);
  };
  initNative(rebate);
}
