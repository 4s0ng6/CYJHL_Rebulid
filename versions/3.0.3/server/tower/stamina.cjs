// Original rule text3043: start10, recover1/30s, cap10; each fight costs1.
const maximum=10,interval=30000;
function read(run,now=Date.now()){
  const amount=run.muscle??maximum,time=run.muscleTime??now;
  const ticks=Math.max(0,Math.floor((now-time)/interval)),muscle=Math.min(maximum,amount+ticks);
  return {muscle,muscleTime:muscle===maximum?now:time+ticks*interval,serverTime:now};
}
function spend(run,amount=1,now=Date.now()){
  const state=read(run,now);
  if(state.muscle<amount)return false;
  run.muscle=state.muscle-amount;run.muscleTime=state.muscleTime;
  return true;
}
module.exports={read,spend,maximum,interval};
