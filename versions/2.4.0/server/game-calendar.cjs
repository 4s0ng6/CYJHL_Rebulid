// CalendarMgr.setupHour uses server epoch milliseconds, not local clock hours
// or the character's accumulated age. Each original hour lasts 1,800 seconds.
function hour(now=Date.now()) {
  if(!Number.isFinite(now)||now<0)throw Error('游戏时辰时间无效');
  return Math.floor(now*.001/1800)%12+1;
}
module.exports={hour};
