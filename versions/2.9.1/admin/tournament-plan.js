// Same Beijing timestamps for the admin preview and the saved knockout draw.
(function(root) {
  'use strict';
  function plan(count, signupEnd, {durationMinutes, breakMinutes}) {
    if (!Number.isInteger(count) || count<2 || count>32) throw Error('请添加 2 至 32 名参赛者');
    if (!Number.isInteger(durationMinutes) || durationMinutes<1 || durationMinutes>1440)
      throw Error('每轮时长须为 1 至 1440 分钟');
    // Entry opens five minutes before the next match. Reserve that entire window.
    if (!Number.isInteger(breakMinutes) || breakMinutes<5 || breakMinutes>1440)
      throw Error('赛前准备时间须为 5 至 1440 分钟');
    const rounds=[];
    let end=signupEnd;
    for(let round=8-Math.ceil(Math.log2(count));round<=7;round++){
      const start=end+breakMinutes*60000;
      end=start+durationMinutes*60000;
      if(!Number.isSafeInteger(end) || !Number.isFinite(new Date(end).getTime()))throw Error('比赛时间超出范围');
      rounds.push({round,start,end});
    }
    return rounds;
  }
  if (typeof module==='object' && module.exports) module.exports=plan;
  else root.tournamentPlan=plan;
})(typeof window==='object'?window:globalThis);
