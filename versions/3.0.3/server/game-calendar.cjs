// CalendarMgr.setupHour uses server epoch milliseconds, not local clock hours
// or the character's accumulated age. Each original hour lasts 1,800 seconds.
function hour(now=Date.now()) {
  if(!Number.isFinite(now)||now<0)throw Error('游戏时辰时间无效');
  return Math.floor(now*.001/1800)%12+1;
}
// CalendarMgr.setupWeather consumes one independent PCG draw per candidate,
// in table order. The last minute of the slot is normally clear.
function weather(role,now=Date.now()) {
  const tables=require('./config/battle-config.json').tables;
  const current=require('./teams.cjs').activeMap(role) ?? role.map?.savedMapID;
  const area=tables.map[current]?.area;
  const clear={area,weather:0};
  if(!area)return clear;
  const row=tables.gametime[hour(now)];
  const window=require('./activity-schedule.cjs').weatherWindow(now);
  const festival=window?.enabled && now>=window.start && now<=window.end;
  const candidates=row[(festival?'festival':'weather')+area];
  if(!candidates||candidates==='0')return clear;
  const seconds=now*.001, slot=Math.floor(seconds/1800);
  const Random=require('./original.cjs').originalRequire('pcg-random');
  const random=new Random(slot+role.roleID+area);
  for(const pair of candidates.split('|')){
    const [id,chance]=pair.split(',').map(Number);
    if(100*random.number()<chance && seconds-slot*1800<=tables.weather[id].time-60)
      return {area,weather:id};
  }
  return clear;
}
module.exports={hour,weather};
