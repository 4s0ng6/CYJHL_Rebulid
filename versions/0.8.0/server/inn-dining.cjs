// One persisted dining timeline serves foreground, background and offline play.
// Reuse the approved ordinary dining draw; do not infer an offline multiplier
// from the original server-only onhook_ratio/cost columns.
const rules=require('./inn-rules.cjs'),{B}=rules;
const DAY=86400000,ZONE=8*3600000;
const add=(a,b)=>{const n=(a||0)+b;if(!Number.isSafeInteger(n)||n<0)throw Error('客栈数量超出安全范围');return n;};
const interval=inn=>Number(rules.level(inn.hotVal).guestcd)*1000;
const available=inn=>Object.keys(inn.dishBag).filter(id=>B.dishconfig[id]&&inn.dishBag[id]>0).map(Number);
const nextDay=at=>(rules.day(at)+1)*DAY-ZONE;
function summary(inn){return inn.dining.summary ||= {day:inn.day,price:0,pop:0,dishes:{}};}
function reset(inn,at){
  rules.advance(inn,at);
  if(inn.dining.summary?.day!==inn.day)delete inn.dining.summary;
}
function complete(inn,id){
  const table=inn.tableList[id],task=table.tableTaskInfo;
  if(table.state!==1)return;
  if(!Number.isSafeInteger(task.price)||task.price<0||!Array.isArray(task.dishList))throw Error('客栈用餐记录不完整，已保留原存档');
  table.reward[8114]=add(table.reward[8114],task.price);
  inn.hotVal=add(inn.hotVal,1);inn.mhv=Math.max(inn.mhv,inn.hotVal);
  const report=summary(inn);report.price=add(report.price,task.price);report.pop=add(report.pop,1);
  for(const dish of task.dishList)report.dishes[dish]=add(report.dishes[dish],1);
  table.state=0;table.tableTaskInfo={};
}
function start(inn,id,at,draw){
  const choices=available(inn),table=inn.tableList[id];
  if(!choices.length||table.state!==0)return false;
  const count=draw(1,Math.min(3,choices.length)),dishList=[];let duration=0,price=0;
  for(let i=0;i<count;i++){
    const dish=choices.splice(draw(0,choices.length-1),1)[0],cfg=B.dishconfig[dish];
    dishList.push(dish);inn.dishBag[dish]--;duration+=cfg.eattime;price=add(price,cfg.price);
  }
  const seconds=Math.floor(at/1000);
  table.state=1;table.tableTaskInfo={beginTime:seconds,endTime:seconds+duration,dishList,price};
  inn.gn=add(inn.gn,1);
  inn.dining.nextGuest=at+interval(inn);
  return true;
}
function advance(inn,now,draw){
  if(!Number.isSafeInteger(now)||now<0)throw Error('客栈服务时钟无效');
  // Validate before a day reset or completion can discard the evidence. This
  // applies to legacy saves too, including tasks that appear already overdue.
  for(const table of Object.values(inn.tableList))if(table.state===1){
    const task=table.tableTaskInfo;
    if(!task||!Number.isSafeInteger(task.beginTime)||task.beginTime<0||
      !Number.isSafeInteger(task.endTime)||task.endTime<task.beginTime||!Number.isSafeInteger(task.endTime*1000))
      throw Error('客栈用餐时钟损坏，已保留原存档');
  }
  if(!inn.dining){
    // Old saves have no trustworthy last-visit clock. Keep their completed
    // tables, but never invent sales before this first compatible request.
    inn.dining={clock:now,nextGuest:now+interval(inn)};
    reset(inn,now);
    for(const [id,table]of Object.entries(inn.tableList))if(table.state===1&&table.tableTaskInfo.endTime*1000<=now)complete(inn,id);
    return;
  }
  const clock=inn.dining;
  if(!Number.isSafeInteger(clock.clock)||clock.clock<0||!Number.isSafeInteger(clock.nextGuest)||clock.nextGuest<0)throw Error('客栈经营时钟损坏，已保留原存档');
  if(now<clock.clock)return; // A wall-clock correction must not replay sales.
  let cursor=clock.clock;
  for(;;){
    reset(inn,cursor);
    const tables=Object.entries(inn.tableList);
    for(const [id,table]of tables)if(table.state===1&&table.tableTaskInfo.endTime*1000<=cursor)complete(inn,id);
    if(cursor>=now)break;
    const busy=tables.filter(([,table])=>table.state===1);
    let completion=Infinity;
    for(const [,table]of busy){
      const end=table.tableTaskInfo.endTime*1000;
      if(!Number.isSafeInteger(end)||end<=cursor)throw Error('客栈用餐时钟损坏，已保留原存档');
      completion=Math.min(completion,end);
    }
    const free=tables.find(([,table])=>table.state===0),hasFood=available(inn).length>0;
    if(!hasFood&&!busy.length||!tables.length){
      reset(inn,now);clock.nextGuest=Math.max(clock.nextGuest,now+interval(inn));break;
    }
    const midnight=nextDay(cursor),hours=rules.business(cursor);
    let arrival=Infinity;
    if(hasFood&&inn.gn<rules.level(inn.mhv).guest){
      if(free){
        arrival=Math.max(cursor,clock.nextGuest,hours.tableStartTime);
        if(arrival>=hours.tableEndTime)arrival=Infinity;
      }else clock.nextGuest=Math.max(clock.nextGuest,completion+interval(inn));
    }
    const event=Math.min(completion,arrival,midnight,now);
    cursor=event;
    if(event===arrival&&event<midnight){
      start(inn,free[0],event,draw);
    }
  }
  clock.clock=now;
}
function consumeSummary(inn){
  const report=inn.dining.summary;
  delete inn.dining.summary;
  return report?.price>0?{showRewardPrice:report.price,showRewardPop:report.pop,costDishMap:report.dishes}:{};
}
module.exports={advance,start,consumeSummary};
