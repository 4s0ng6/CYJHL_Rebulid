export function installLunarPalace(req){
  const chess=req('ChessActiveModel').ChessActiveModel,shop=req('HalloweenShopModel').HalloweenShopModel;
  const messages=req('MessageCenter').MessageCenter,http=req('NetMgr').NetMgr.http;
  const h=req('HttpConst').HttpConst,h3=req('HttpConst3').HttpConst3;
  let turn=null,selection=null;
  const send=http.sendRequest;
  http.sendRequest=function(method,p,...rest){
    if(method===h3.FLING_MOONSTEP)p={...p,localLunarTurn:turn};
    return send.call(this,method,p,...rest);
  };
  const mask=http.sendReqWithMask;
  http.sendReqWithMask=function(method,p,...rest){
    if(method===h.GET_HLEX_CHANGEITEMDATA)selection=null;
    if(method===h.EXCHANGE_HLEX_CHANGEITEM&&selection?.id===p.itemID)
      p={...p,localFestivalSerial:selection.serial};
    return mask.call(this,method,p,...rest);
  };
  for(const model of [chess,shop]){
    const init=model.init;
    model.init=function(){messages.removeAll(this);return init.apply(this,arguments);};
    model.init();
  }
  for(const method of [h3.GET_MOONSTEP_DATA,h3.FLING_MOONSTEP])messages.on(method,(_,data)=>{
    if(data.eRet===1)turn=data.localLunarTurn;
  },installLunarPalace);
  messages.on(h.GET_HLEX_CHANGEITEMDATA,(_,data)=>{
    if(data.eRet===1&&data.localFestivalItem===shop.curItemObj?.[0])selection={id:data.localFestivalItem,serial:data.localFestivalSerial};
  },installLunarPalace);
}
