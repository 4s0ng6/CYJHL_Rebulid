export function installKoiActivity(req) {
  const model=req('FishShadowModel').FishShadowModel, messages=req('MessageCenter').MessageCenter;
  const h=req('HttpConst3').HttpConst3, http=req('NetMgr').NetMgr.http;
  const mutations=[h.OPTION_KOICARP_WWARDS,h.LOTTERY_KOICARP_DATA,h.FISH_TASK_REWARD_EVENT];
  const dispatch=messages.dispatch;
  let revision, start, role;
  messages.dispatch=function(name,data) {
    if ((name===h.GETKOICARP_DATA || mutations.includes(name)) && data?.eRet===1) {
      // Read before dispatch. Native callbacks can immediately start the next request.
      if (role===data.localKoiRole && start===data.localKoiStart && revision>data.localKoiRevision) return;
      role=data.localKoiRole; start=data.localKoiStart; revision=data.localKoiRevision;
      if (name===h.OPTION_KOICARP_WWARDS) model.tempId=data.id;
    }
    return dispatch.apply(this,arguments);
  };
  function send(method,payload) {
    http.sendRequest(method,{...payload,localKoiStart:start,localKoiRevision:revision,localKoiRole:role});
  }
  model.reqSelectItem=function(id,index) {
    this.tempId=id;
    send(h.OPTION_KOICARP_WWARDS,{id,index});
  };
  model.reqLotteryData=function(type) {
    this.lotteryType=type;
    send(h.LOTTERY_KOICARP_DATA,{type});
    return true;
  };
  req('FishShadowTask').default.prototype.reqReceiveAwards=function(id) {
    send(h.FISH_TASK_REWARD_EVENT,{id});
  };
}
