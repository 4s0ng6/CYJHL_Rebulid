'use strict';
// Match dates in the original tables before applying any operator schedule.
// Different campaigns can share the same dates. Require an item from the
// campaign's delItem list in the gift, not just a consecutive gift ID.
function campaigns({active,gift_permanent}) {
  const events=Object.values(active).filter(a=>a.begintime.length===1&&a.endtime.length===1&&a.delItem!=='0')
    .map(a=>({id:a.id,start:a.begintime[0],end:a.endtime[0],playEnd:a.activeendtime[0],
      items:new Set(a.delItem.split('|').map(v=>Number(v.split(',')[1])))}));
  const result=new Map();
  for (const row of Object.values(gift_permanent)) {
    if (!row.begintime || !row.endtime) continue;
    const ids=row.award.split('|').map(v=>Number(v.split(',')[0]));
    const matches=events.filter(a=>a.start===row.begintime &&
      (row.endtime===a.end || row.endtime===a.playEnd) && ids.some(id=>a.items.has(id)));
    if(matches.length>1)throw Error('礼包 '+row.id+' 对应多项活动，请核对原表');
    if(matches.length)result.set(row.id,{activity:matches[0].id,playingOnly:row.endtime<matches[0].end});
  }
  return result;
}
module.exports={campaigns};
