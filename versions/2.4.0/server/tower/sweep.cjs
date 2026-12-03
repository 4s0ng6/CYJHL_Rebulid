const store=require('../store.cjs'),T=require('./state.cjs');
function data(run,maximum){
  const out={items:run.items,clv:run.floor,beginLv:run.floor,canSweep:run.floor<maximum,awardObj:{},eggs:{},qiyus:{},pandas:{},shopids:{},shopidsBook:{},isHaveEvent:false};
  for(const [floor,node]of Object.entries(run.nodes)){
    const event=T.B.lh_event[node.eventID];if(!event||node.eventDone||!require('./event-policy.cjs').enabled(node.eventID))continue;
    const row={lv:Number(floor),eventID:node.eventID};
    if([1,3,9].includes(event.type)){out.qiyus[floor]=row;out.isHaveEvent=true;}
    else if(event.type===4){if(event.parameter[0]===10459)out.shopids[floor]=row;else out.shopidsBook[floor]=row;}
    else if(event.type===5){out.pandas[floor]={...row,panda:node.panda||[]};out.isHaveEvent=true;}
    else if(event.type===11){out.eggs[floor]={...row,egg:[...event.parameter.slice(1),node.attrType]};out.isHaveEvent=true;}
  }
  return out;
}
function rpc(method,p,role){
  if(!['GetNewSweepTowerData','newSweepTower','sweepTower','closeNewSweepTowerByLv'].includes(method))return null;
  const run=role.towerRun,maximum=role.tower?.floor||0;
  if(!run||maximum<run.floor)return {eRet:2};
  if(method==='GetNewSweepTowerData')return {eRet:1,batch_sweep_data:data(run,maximum),...require('./stamina.cjs').read(run)};
  if(method==='closeNewSweepTowerByLv'){
    const node=run.nodes[Number(p.lv)];if(!node)return {eRet:2};store.update(r=>{r.towerRun.nodes[p.lv].eventDone=true;delete r.towerRun.activeEventFloor;});
    return {eRet:1,batch_sweep_data:data(store.get().towerRun,maximum)};
  }
  if(p.isAd)return {eRet:3};
  const cost=role.monthCardEnd>Date.now()?0:Number(require('../config/constants.json')[208]);
  if(cost&&(!p.isPay||role.curGold<cost))return {eRet:3};
  const start=run.floor+(T.node(run,run.floor).s?1:0),end=Math.min(maximum,start+9);
  if(start>end)return {eRet:2};
  const awardObj={};
  store.update(r=>{r.curGold-=cost;const run=r.towerRun;for(let floor=start;floor<=end;floor++){
      const node=T.node(run,floor);node.s=1;const [dust,exp,potential,coins]=T.B.lh_level[floor].dust;
      for(const [id,n]of [[5,dust],[4002,exp],[4003,potential],[4001,coins]]){T.grant(r,id,n);awardObj[id]=(awardObj[id]||0)+n;}
    }run.floor=end;
  });
  const batch=data(store.get().towerRun,maximum);Object.assign(batch,{beginLv:start,awardObj});
  return {eRet:1,batch_sweep_data:batch,...require('./stamina.cjs').read(store.get().towerRun)};
}
module.exports={rpc,data};
