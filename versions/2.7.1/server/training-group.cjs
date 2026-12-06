const B=require('./config/battle-config.json').tables,T=require('./config/tables.json');
const npcID=90004001,hp=2500000,rooms=new Map();
const npc={...require('./training.cjs').dummy(hp),NpcID:npcID,NpcName:'localGroupTrainingDummy',fightarray:[npcID]};
B.npc[npcID]=T.npc[npcID]=npc;
B.elite_npc[npcID]={id:npcID,alone:1,need_leader:0,fuben:0,roll:0};
B.fightarray[npcID]={...B.fightarray[1028],id:npcID,array_a:Array.from({length:16},(_,i)=>i===9?npcID:0),randombuff:[],afterfight:'0'};
function team(roleID,create=false){
  let value=rooms.get(Number(roleID));
  if(create&&(!value||!require('./battle/group-rooms.cjs').active(value.soloBattles?.[roleID]))){
    value={id:-Number(roleID),leader:Number(roleID),members:new Set([Number(roleID)]),entered:true,copyType:0,epoch:Date.now(),killed:[],gears:[],soloBattles:{},training:true};
    rooms.set(Number(roleID),value);
  }
  return value;
}
function resolve(roleID,id,roomID,create=false){
  return Number(id)===npcID||Number(roomID)===-Number(roleID)?team(roleID,create):null;
}
function configure(entity){
  entity.localDummy=true;
  for(const [name,value]of Object.entries({hp,mp:0,attack:0,defense:0,hitChance:0,dodge:0,strength:0,shenfa:0,gengu:0,perception:0}))
    Object.defineProperty(entity[name],'finalValue',{configurable:true,get:()=>value});
  entity.hp.init();entity.mp.init();entity.initialHp=entity.initialHpLimit=hp;
}
const close=roleID=>rooms.delete(Number(roleID));
module.exports={npcID,hp,team,resolve,configure,close};
