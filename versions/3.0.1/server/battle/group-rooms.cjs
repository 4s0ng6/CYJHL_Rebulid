const B=require('../config/battle-config.json').tables;
function valid(g){
  if(!g)return false;
  if(!g.invalidatedByRoleRevision&&require('./role-revisions.cjs').matches(g.roleRevisions))return true;
  g.abandoned=true;g.invalidatedByRoleRevision=true;
  return false;
}
function active(g){
  return !!g&&valid(g)&&!g.abandoned&&!require('./group-victory.cjs')(g)&&Object.entries(g.players).some(([id,p])=>!p.isDead&&!g.escaped.has(id));
}
function get(team,roleID,npcID){
  if(!team)return null;
  const own=team.soloBattles?.[roleID];
  if(team.normalNPC || team.training)return own;
  if(npcID)return B.elite_npc[npcID]?.alone?own:team.groupBattle;
  return active(own)?own:team.groupBattle||own;
}
function notify(team,g,name,data){
  const teams=require('../teams.cjs');
  for(const id of Object.keys(g.players))teams.sendRole(Number(id),name,data);
}
module.exports={active,get,notify,valid};
