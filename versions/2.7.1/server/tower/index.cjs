const store=require('../store.cjs'),T=require('./state.cjs'),battle=require('./battle.cjs');
const names=new Set(['GetClimbingTowerData','chanllengeTower','leaveTower','towerEquip','enterPVEBattle','beginPVEBattle','TowerBattleResult','getEventAward','GetTowerSpecialShop','BuyTowerProp','getPandaEvent','choosePandaEvent','lookSecretEvent','chooseSecretEvent','activateTowerEvent','revive','GetNewSweepTowerData','newSweepTower','sweepTower','closeNewSweepTowerByLv']);
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function rpc(method,p){
  if(!names.has(method))return null;
  const marked=data=>({localSpecialBattleID:p.localSpecialBattleID,localSpecialBattleRequestID:p.localSpecialBattleRequestID,...data});
  const role=store.get(),run=role.towerRun,left=role.towerDay===day()?0:1;
  if(method==='GetClimbingTowerData')return {eRet:1,towerArray:[run?.floor||1,role.tower?.floor||0,run?.items||{5:0},Object.fromEntries(Object.entries(run?.equips||{}).map(([id,n])=>[id,[1,n]])),run?1:left,run?.buffs||[],(role.tower?.floor||0)>0,role.tower?.floor||0],chickenLegNum:0,...(run?require('./stamina.cjs').read(run):{})};
  if(method==='GetNewSweepTowerData'&&!run){if(!left||!(role.tower?.floor>0))return {eRet:2};store.update(r=>{r.towerRun=T.create(r);r.towerDay=day();});return require('./sweep.cjs').rpc(method,p,store.get());}
  if(method==='chanllengeTower'){
    const floor=Number(p.lv);
    if(!run){if(!left||floor!==1)return {eRet:4};store.update(r=>{r.towerRun=T.create(r);r.towerDay=day();});}
    else if(floor!==run.floor){if(floor!==run.floor+1||!T.B.lh_level[floor]||!T.node(run,run.floor).s)return {eRet:2};store.update(r=>{r.towerRun.floor=floor;delete r.towerRun.activeEventFloor;});}
    store.update(r=>{T.node(r.towerRun,r.towerRun.floor);});return T.payload(store.get().towerRun);
  }
  if(!run)return ['beginPVEBattle','TowerBattleResult','revive'].includes(method)
    ? {eRet:0,localSpecialBattleID:p.localSpecialBattleID,localBattleRejected:true,message:'福地探索已结束，旧战斗已失效，请重新读档'} : marked({eRet:2});
  if(method==='towerEquip'){
    const slot=Number(p.EquipmentType),id=Number(p.itemID),item=T.B.item[id];
    if(!Number.isInteger(slot)||slot<1||slot>9||id&&(!item||item.EquipType!==slot||!run.equips[id]&&!role.PlayerEquip[id]))return {eRet:2};
    store.update(r=>{r.towerRun.equipments[slot]=id||null;});return {eRet:1,EquipmentType:slot,itemID:id};
  }
  if(method==='revive')return marked(battle.revive(role,p));
  const sweep=require('./sweep.cjs').rpc(method,p,role);if(sweep)return sweep;
  if(method==='enterPVEBattle')return marked(battle.begin(role,p));
  if(method==='beginPVEBattle')return marked(battle.action(role,p));
  if(method==='TowerBattleResult')return marked(battle.settle(role,p));
  if(method==='leaveTower'){
    const rewardArray={};
    store.update(r=>{if(Number(p.type)===1){for(const[id,n]of Object.entries({...run.items,...run.equips}))if(n>0&&T.B.lh_temporary[id]?.main===1){require('../gameplay-inventory.cjs').change(r,id,n);rewardArray[id]=n;}
      const reached=Math.max(0,...Object.entries(run.nodes).filter(([,node])=>node.s===1).map(([floor])=>Number(floor)));
      require('../shop-pass.cjs').cleared(r,3,reached);
      delete r.towerRun;}r.map=run.returnMap;});
    battle.battles.delete(String(role.roleID));require('./multiplayer.cjs').close(role.roleID);
    const saved=store.get();return {eRet:1,equipments:saved.equipments,PlayerEquip:saved.PlayerEquip,...(Object.keys(rewardArray).length?{rewardArray}:{})};
  }
  return require('./events.cjs').rpc(method,p,role)||{eRet:2};
}
module.exports={rpc};
