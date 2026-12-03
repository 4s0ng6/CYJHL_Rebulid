const T=require('./state.cjs'),{B}=T,store=require('../store.cjs'),crypto=require('node:crypto'),rewards=require('./rewards.cjs');
function rpc(method,p,role){
  const run=role.towerRun,floor=Number(p.lv)||run.activeEventFloor||run.floor,n=run.nodes[floor],event=B.lh_event[n?.eventID];
  if(!['getEventAward','GetTowerSpecialShop','BuyTowerProp','getPandaEvent','choosePandaEvent','lookSecretEvent','chooseSecretEvent','activateTowerEvent'].includes(method))return null;
  if(!n?.s||!event||!require('./event-policy.cjs').enabled(n.eventID))return {eRet:2};
  if(method==='GetTowerSpecialShop'){
    if(event.type!==4||event.parameter[0]!==Number(p.npcID))return {eRet:2};
    if(!n.shop){store.update(r=>{const node=r.towerRun.nodes[floor];node.shop=Object.values(B.lh_shop).filter(s=>s.npc===event.parameter[0]&&crypto.randomInt(100)<s.probability).map(s=>s.ID);});}
    const saved=store.get().towerRun;
    return {eRet:1,shopData:Object.fromEntries(saved.nodes[floor].shop.map(id=>[id,B.lh_shop[id]])),selfData:saved.shops};
  }
  if(method==='BuyTowerProp'){
    const id=Number(p.itemID),num=Number(p.itemNum),item=n.shop?.map(id=>B.lh_shop[id]).find(s=>s.item===id);
    if(!item||!Number.isSafeInteger(num)||num<1||item.limit&&(run.shops[id]?.n||0)+num>item.limit)return {eRet:3};
    const cost=item.price*num,gold=item.payment===2;
    if((gold?role.curGold:run.items[5])<cost)return {eRet:2};
    store.update(r=>{if(gold)r.curGold-=cost;else r.towerRun.items[5]-=cost;T.grant(r,id,num);const row=r.towerRun.shops[id]||={n:0};row.n+=num;});
    return {eRet:1,itemID:id,hjzcNum:store.get().towerRun.items[5]};
  }
  if(n.eventDone&&!['lookSecretEvent','chooseSecretEvent'].includes(method))return {eRet:2};
  if(method==='getEventAward'){
    if(![2,9,11].includes(event.type)||Number(p.eventID)!==event.id)return {eRet:2};
    if(event.type===11&&!n.eventBattleWon)return {eRet:2};
    return rewards.unavailable(event.reward);
  }
  if(method==='getPandaEvent'){
    if(event.type!==5)return {eRet:2};
    if(!n.panda){store.update(r=>{const node=r.towerRun.nodes[floor],pool=Object.keys(B.lh_panda).map(Number);node.panda=[];while(node.panda.length<3)node.panda.push(pool.splice(crypto.randomInt(pool.length),1)[0]);});}
    return {eRet:1,eventArr:store.get().towerRun.nodes[floor].panda};
  }
  if(method==='choosePandaEvent'){
    const chosen=n.panda?.[Number(p.idx)],row=B.lh_event[B.lh_panda[chosen]?.event];
    if(event.type!==5||!row)return {eRet:2};
    if(row.type===2||row.type===10)return rewards.unavailable(row.reward);
    const response={eRet:1};
    store.update(r=>{const run=r.towerRun,node=run.nodes[floor];run.activeEventFloor=floor;if(row.type===6||row.type===7){const buff=T.pick(row.parameter);run.buffs.push(buff);response.buffID=buff;}
      else if(row.type===8){node.map=row.parameter[0];node.pavilion=true;node.secret=Array.from({length:3},()=>crypto.randomInt(10));node.claimed=[];}
      else throw Error('福地熊猫事件缺少对应规则');
      T.finishEvent(run,floor);
    });return response;
  }
  if(method==='lookSecretEvent'){
    if(!n.pavilion||B.lh_pavilion[p.npcID]?.type!==3)return {eRet:2};
    return {eRet:1,secret:n.secret};
  }
  if(method==='chooseSecretEvent'){
    const id=Number(p.npcID),row=B.lh_pavilion[id];
    if(!n.pavilion||!row||row.type===3||n.claimed.includes(id)||row.type===2&&String(p.secret)!==n.secret.join(''))return {eRet:3};
    return rewards.unavailable(row.reward);
  }
  if(method==='activateTowerEvent'&&event.type===3&&event.parameter.includes(Number(p.eventID))){
    store.update(r=>{r.towerRun.nodes[floor].eventID=Number(p.eventID);r.towerRun.activeEventFloor=floor;});
    return T.payload(store.get().towerRun);
  }
  return {eRet:2};
}
module.exports={rpc};
