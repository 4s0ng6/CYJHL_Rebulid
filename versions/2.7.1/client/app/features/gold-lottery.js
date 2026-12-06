export function installGoldLottery(req) {
  const ui=req('GoldLotteryUI').default.prototype;
  for (const name of ['onGetData','onExtract']) {
    const original=ui[name];
    ui[name]=function(event,data) {
      if (data?.eRet===1) this.localGoldTurn=data.localGoldTurn;
      return original.apply(this,arguments);
    };
  }
  ui.reqExtract=function(id) {
    req('NetMgr').NetMgr.http.sendRequest(req('HttpConst3').HttpConst3.GOLD_LOTTERY_EXTRACT,{id,localGoldTurn:this.localGoldTurn});
  };
}
