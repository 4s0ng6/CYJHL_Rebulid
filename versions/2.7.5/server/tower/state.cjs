const {tables:B,global:limits}=require('../config/battle-config.json'),crypto=require('node:crypto'),policy=require('./event-policy.cjs');
const {npcSkillLevel,basicSkillAttribute}=require('../../client/rules/cycle-data.js');
const pick=a=>a[crypto.randomInt(a.length)];
function create(role){const now=Date.now();return {floor:1,revives:0,muscle:10,muscleTime:now,items:{5:0},equips:{},equipments:structuredClone(role.equipments),buffs:[],nodes:{},events:{},shops:{},finishedTasks:Object.fromEntries(role.finishTaskObj.map(row=>row.split(','))),returnMap:structuredClone(role.map),started:now};}
function event(run,floor,random=n=>crypto.randomInt(n)){
  const row=B.lh_level[floor],eligible=id=>{const e=B.lh_event[id];return policy.enabled(id)&&(!e.thisnum||!run.events[id])&&(!e.interval||floor-(run.events[id]||-e.interval)>=e.interval);};
  for(let i=5;i>=1;i--){const pool=row['event'+i].filter(eligible);if(pool.length&&random(1000)<row['event_raio'+i]){const id=pick(pool),e=B.lh_event[id];run.events[id]=floor;return e.type===3?e.parameter.find(id=>!B.lh_event[id].over||!Object.hasOwn(run.finishedTasks,B.lh_event[id].over))||0:id;}}
  return 0;
}
function node(run,floor){
  if(run.nodes[floor])return run.nodes[floor];
  const cfg=B.lh_level[floor],id=pick(cfg.type===2?cfg.boss:cfg.monster),eventID=event(run,floor),map=pick(B.lh_randommap[cfg.type].map);
  return run.nodes[floor]={id,l:cfg.bosslevel,s:0,eventID,map,attrType:crypto.randomInt(1,8),eventDone:false};
}
function attributeType(id,node){
  // Array members use their individual templates. A single opponent's
  // attribute comes from the saved roll sent to ObjParseHelper.
  const grouped=B.npc[node.id]?.fightarray.some(formation=>B.fightarray[formation]);
  return grouped ? B.npc[id].AttributeType : node.attrType;
}
function payload(run){
  const n=node(run,run.floor),eventID=policy.enabled(n.eventID)?n.eventID:0,event=B.lh_event[eventID];
  return {eRet:1,npcArr:[{id:n.id,l:n.l,s:n.s}],
    mapID:n.map,eventID:n.eventDone?0:eventID,attrType:attributeType(n.id,n),...require('./stamina.cjs').read(run),
    eggNpc:event?.type===11&&!n.eventBattleWon?[event.parameter[1],event.parameter[2],n.attrType]:[],canActivateStatus:false,eventIds:[],chickenLegNum:0};
}
function grant(role,id,n){
  const run=role.towerRun,item=B.item[id];
  if(Number(id)===5||B.lh_temporary[id]){const bag=item?.Type===1?run.equips:run.items;bag[id]=(bag[id]||0)+n;}
  else require('../gameplay-inventory.cjs').change(role,id,n);
}
function finishEvent(run,floor=run.floor){const n=node(run,floor);n.eventDone=true;run.events[n.eventID]=floor;}
function finishTask(role,id){
  const run=role.towerRun;if(!run)return;
  const floor=run.activeEventFloor||run.floor,n=run.nodes[floor],event=B.lh_event[n?.eventID];
  if(!event||!String(B.tasknew[id]?.['Pre-Require']).includes('18,'+event.id+','))return;
  run.finishedTasks[id]=0;
  if(event.over===id)finishEvent(run,floor);
}
function npcData(role,id,floorID=role.towerRun.floor,level=null){
  const n=structuredClone(B.npc[id]),floor=node(role.towerRun,floorID),baseLevel=level??floor.l;
  const cycle=require('../progression.cjs').cycle(role),row=B.level[baseLevel];
  const skillLevel=npcSkillLevel(baseLevel,cycle,B.constant[88].Date,limits.topSkillLevel);
  Object.assign(n,{HP:row.HP,MP:row.MP,exp:row.exp,AttributeType:attributeType(id,floor)});
  // The native NPC packet carries expanded primary attributes. initRivalEntity
  // does not assign Attributelv1.basicSkillLv as the player factory does.
  for(const key of ['bili','shenfa','gengu','wuxing'])n[key]+=basicSkillAttribute(skillLevel);
  for(const key of ['jineng','qinggong','neigong'])n[key][1]=skillLevel;
  n.fistSkill=[1,skillLevel];
  return n;
}
function battleData(role){
  const run=role.towerRun,data=require('../battle-runtime.cjs').snapshot(role),veins=data.veinObj[1];
  for(const id of Object.keys(veins)){const c=B.acupoint[id];if([1,2].includes(c.meridians)&&B.meridians[c.meridians].acupoint6.includes(Number(id)))veins[id]=0;}
  Object.assign(data,{tower:1,buffs:run.buffs,equipments:run.equipments});
  for(const [id,n]of Object.entries(run.equips))data.equips[id]=[1,n];
  return data;
}
module.exports={B,pick,create,node,payload,grant,finishEvent,finishTask,npcData,event,battleData};
