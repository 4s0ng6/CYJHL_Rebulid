const store=require('../store.cjs');
const formations=require('../config/battle-config.json').tables.fightarray;
const groupDeadline=require('./group-deadline.cjs');
const won=require('./group-victory.cjs');
const living=actor=>actor&&!actor.isDead&&actor.hp.remaining>0;
function participants(g){
  return Object.keys(g.players).filter(id=>living(g.players[id])&&!g.escaped.has(id));
}
function waiting(g){
  return g.teamEncounter&&g.started&&!g.abandoned&&!g.roundReleased&&
    !g.transition&&!won(g)&&participants(g).length>0;
}
function readyActors(g){
  if(!waiting(g))return [];
  return participants(g).filter(id=>g.pendingCommands[id]).flatMap(id=>{
    const partner=g.partners[id];
    return partner?.active&&living(partner.entity)?[id,partner.key]:[id];
  });
}
function partnerLocked(g,partner){
  return !!(g.teamEncounter&&partner&&
    (!living(partner.entity)||(partner.switchedAt!=null&&partner.switchedAt===g.roundStartSeq)));
}
function enqueue(g,id,p){
  if(!waiting(g)||!participants(g).includes(id)||g.pendingCommands[id])return false;
  g.pendingCommands[id]={...p};
  g.roundReleased=participants(g).every(key=>g.pendingCommands[key]);
  if(g.roundReleased)stop(g);
  return true;
}
// RTMPBattleUI.setup uses 15 seconds unless fightarray specifies a positive time.
function duration(g){
  const seconds=formations[g.formationId]?.time;
  return (seconds>0?seconds:15)*1000;
}
function stop(g){
  g.roundTimer?.cancel();
  g.roundTimer=null;
  g.roundDeadline=0;
}
function reset(g){
  stop(g);
  g.pendingCommands={};
  g.roundReleased=false;
  g.roundStartSeq=g.seq;
}
// The first completed playback (or an actual choice) opens one shared
// decision window. Polls, reconnects, and speed changes cannot extend it.
function start(g,expire){
  if(!waiting(g)||g.roundDeadline)return;
  g.roundDeadline=Date.now()+duration(g);
  const timer=g.roundTimer=groupDeadline(g.roundDeadline,()=>{
    if(g.roundTimer===timer)expire();
  });
}
function expired(g){
  return g.roundDeadline>0&&Date.now()>=g.roundDeadline&&waiting(g);
}
function releaseExpired(g){
  if(!expired(g))return false;
  // Use the ordinary attack path, including current weapon, control effects
  // and live target selection. Never opt into an enhanced normal attack.
  for(const id of participants(g))g.pendingCommands[id]??={action:1,useMp:0};
  g.roundReleased=true;
  stop(g);
  return true;
}
function targetFor(g,targetID,retarget=true){
  const chosen=g.enemies[String(targetID)];
  if(chosen&&!chosen.friendly&&(!retarget||living(chosen.entity)))return chosen;
  // Avoid optional regenerating guards and vines already held at 1% by Ef202.
  const available=Object.values(g.enemies).filter(n=>!n.friendly&&living(n.entity));
  const objectives=available.filter(n=>n.completionRequired!==false);
  const pool=objectives.length?objectives:available;
  return pool.find(({entity})=>!entity.lockHpEfs?.some(effect=>
    entity.hp.remaining<=Math.floor(entity.hp.limit*effect.dataN[0]*.01)))||pool[0];
}
function run(g,commands,adapt,items,key){
 const input=g.pendingCommands[key],actor=g.players[key];if(!input)return false;
 const target=targetFor(g,input.targetID);
 if(!target)return false;
 const bs=g.units[key][target.key];commands.prepare(bs,actor,target.entity,g);
 const extra=store.withRole(Number(key),()=>commands.act(g,bs,actor,input,Number(input.action),Number(input.skillID)||actor.attackSkillEquipped));
 require('./group-status.cjs').notifyDeaths(g);
 items.push(...adapt(bs,target));
 const meta={r:g.round-1,scene:[],dotInfos:[],eventInfos:[]};
 if(extra?.move)items.push([10,meta,[],key,[extra.move],[]]);
 if(extra?.medicine){const[a,b,item,hp,limit,mp]=extra.medicine;items.push([3,meta,[],a,b,item,hp,limit,[],mp]);}
 return true;
}
module.exports={participants,waiting,readyActors,partnerLocked,enqueue,duration,stop,reset,start,releaseExpired,targetFor,run};
