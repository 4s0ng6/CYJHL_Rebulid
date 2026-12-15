// CalendarMgr and WeatherPage both read gametime's festival columns using the
// interval on the row. Keep their native seeds, probability order and forecasts.
export function installActivityWeather({req,S}){
  if(S.applyWeatherWindow)return;
  const cf=req('CFMgr'),get=cf.getItem,time=req('TimeMgr').TimeMgr;
  const page=req('WeatherPage').WeatherPage.prototype,render=page.setData;
  let schedule=null,forecastNow=null,previouslyOpen=false;
  page.setData=function(){
    const previous=forecastNow;
    forecastNow=time.getSTimestamp();
    try{return render.apply(this,arguments);}finally{forecastNow=previous;}
  };
  cf.getItem=function(id,table){
    const row=get.apply(this,arguments);
    if(table!=='gametime'||!row)return row;
    if(!schedule?.enabled)return {...row,begintime:1,endtime:0};
    let {start,end}=schedule;
    if(forecastNow!==null){
      // The native forecast evaluates the current slot at its start. A local
      // administrator can activate or close a campaign partway through it.
      const currentSlot=Math.floor(forecastNow/1800000)*1800000;
      if(start>currentSlot && start<=forecastNow)start=currentSlot;
      if(end>=currentSlot && end<forecastNow)end=currentSlot-1;
    }
    return {...row,begintime:start,endtime:end};
  };
  S.applyWeatherWindow=function(value){
    if(value && (!Number.isSafeInteger(value.revision)||typeof value.enabled!=='boolean'||
        !Number.isSafeInteger(value.start)||!Number.isSafeInteger(value.end)||value.end<value.start))return;
    if(value && schedule && value.revision<schedule.revision)return;
    const changed=value?.enabled!==schedule?.enabled || value?.start!==schedule?.start || value?.end!==schedule?.end;
    schedule=value;
    const now=time.getSTimestamp(),open=Boolean(value?.enabled && now>=value.start && now<=value.end);
    const refresh=changed || open!==previouslyOpen;
    previouslyOpen=open;
    if(!refresh || !S.ready)return;
    const scene=cc.director.getScene();
    for(const calendar of scene?.getComponentsInChildren('CalendarMgr') || []){
      if(!calendar.menuMgr||!calendar.scene?.weatherLayer)continue;
      calendar.setupHour();
      calendar.setupWeather(req('CalendarMgr').CalendarMgr.weather);
    }
    for(const forecast of scene?.getComponentsInChildren('WeatherForcastPanel') || []){
      if(!forecast.toggleList)continue;
      const selected=forecast.toggleList.find(toggle=>toggle.isChecked)?.node.getComponent('WeatherPage')?.mapID;
      forecast.start();
      const target=forecast.toggleList.find(toggle=>toggle.node.getComponent('WeatherPage')?.mapID===selected)?.node;
      if(target)forecast.onWeatherPageClick({target});
    }
  };
}
