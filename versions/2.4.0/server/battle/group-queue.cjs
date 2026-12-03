const store=require('../store.cjs');
function participants(g){return Object.keys(g.players).filter(id=>!g.players[id].isDead&&g.players[id].hp.remaining>0&&!g.escaped.has(id));}
function waiting(g){return Object.keys(g.players).length>1&&g.started&&!g.roundReleased&&!g.transition;}
function readyActors(g){return Object.keys(g.pendingCommands||{}).flatMap(id=>[id,...(g.partners[id]?.active&&!g.partners[id].entity.isDead?[g.partners[id].key]:[])]);}
function enqueue(g,id,p){g.pendingCommands||={};if(g.pendingCommands[id])return false;g.pendingCommands[id]={...p};g.roundReleased=participants(g).every(id=>g.pendingCommands[id]);return true;}
function reset(g){g.pendingCommands={};g.roundReleased=false;g.roundDeadline=Date.now()+(require('../config/battle-config.json').tables.fightarray[g.formationId]?.time||15)*1000;}
function run(g,commands,adapt,items,key){
 const input=g.pendingCommands[key],actor=g.players[key];if(!input)return false;
 const selected=g.enemies[String(input.targetID)];
 const target=selected&&!selected.friendly&&!selected.entity.isDead&&selected.entity.hp.remaining>0?selected:Object.values(g.enemies).find(n=>!n.friendly&&!n.entity.isDead&&n.entity.hp.remaining>0);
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
module.exports={participants,waiting,readyActors,enqueue,reset,run};
