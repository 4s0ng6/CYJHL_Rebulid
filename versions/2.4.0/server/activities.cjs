// Aggregate only implemented, non-paid native activity pages. Each activity
// owns its dates, ledger and claims; this layer does not invent daily tasks.
function state(role) {
  const sign=require('./sign-in.cjs').activity(role);
  return {...sign,activityList:[...new Set([...sign.activityList,38])],localActivityMenus:sign.activityList.includes(19)?[1009]:[]};
}
function rpc(method) {
  if(!['getAllActivity','getActivityCounts'].includes(method))return null;
  const role=require('./store.cjs').get(),data=state(role);
  if(method==='getAllActivity')return {eRet:1,...data,activityShows:[0,0]};
  return {...require('./sign-in.cjs').view(role),...data,dataArr:{}};
}
module.exports={state,rpc};
