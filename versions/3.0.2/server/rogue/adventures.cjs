// Local interpretation of the supplied encounter catalogue and task rewards.
// Official server selection code is unavailable; probabilities use trunk data.
const crypto=require('crypto'),B=require('../config/battle-config.json').tables;
const {integer}=require('../consumable-quantity.cjs');
const sceneTasks=require('./scene-tasks.cjs');
const task=id=>{const t=B.tasknew[id];return t?.TaskType===3&&t.TaskID>=20000000&&t.TaskID<20100000?t:null;};
function state(run){return run.quests||={accepted:[],finished:{},won:[],seen:[],npcs:[]};}
function draw(run,trunk,random=n=>crypto.randomInt(n)){
 const q=state(run);if(random(100)>=Number(trunk.adventureRate||0))return [];
 const groups=String(trunk.adventureNpc||'0').split('|').filter(s=>s!=='0').map(s=>s.split(',').map(Number));
 const rows=Object.values(B.rogue_adventure).filter(a=>a.npc.every(n=>B.npc[n])&&(groups.some(g=>g.length===a.npc.length&&g.every((n,i)=>n===a.npc[i]))||(trunk.newAdventure||[]).includes(a.id))).filter(a=>a.replay||!q.seen.includes(a.id)).filter(a=>a.Ro_require==='0'||a.Ro_require===`8,${run.role.baseValueAy[50]}`);
 const weighted=rows.map(a=>[a,Number((trunk.newAdventure||[]).includes(a.id)?a.new_rate:a.rate)||0]).filter(([,w])=>w>0),total=weighted.reduce((s,[,w])=>s+w,0);if(!total)return [];
 let roll=random(total);const row=weighted.find(([,w])=>(roll-=w)<0)[0];q.seen.push(row.id);q.npcs=[...row.npc];return [...row.npc];
}
function pre(run,t){const q=state(run),parts=String(t['Pre-Require']).split('|');if(parts.length===1)return parts[0]==='0';const logic=parts.pop(),checks=parts.map(line=>{const [op,id,choice]=line.split(',').map(Number);if(op===1)return Object.hasOwn(q.finished,id)&&q.finished[id]===choice;if(op===5)return (run.role.itemObj[id]||0)>=choice;return false;});return logic==='1'?checks.some(Boolean):checks.every(Boolean);}
function reachable(run,t) {
  const td=run.mapData.td;
  if (!pre(run,t)) return false;
  if (t.ReceiveNpc===0) return sceneTasks[td.mId]?.includes(t.TaskID)===true;
  return state(run).npcs.includes(t.ReceiveNpc) || (td.adv||[]).includes(t.ReceiveNpc);
}
function battleTask(run,npc){return state(run).accepted.map(task).find(t=>t&&(t.Fight===npc||Number(t.SpRequire)===npc));}
function rpc(method,p,run){
 if(!['rogueAcceptTask','getRogueFinishTaskAward'].includes(method))return null;
 const R=require('./state.cjs'),C=require('./commerce.cjs'),q=state(run),t=task(integer(p.taskID));if(!t||!reachable(run,t)||Object.hasOwn(q.finished,t.TaskID))return {eRet:2,message:'此奇遇任务当前不可领取'};
 if(method==='rogueAcceptTask'){if(!q.accepted.includes(t.TaskID))q.accepted.push(t.TaskID);return {...R.current(run),taskID:t.TaskID};}
 if(!q.accepted.includes(t.TaskID)||(t.Type===3&&!q.won.includes(Number(t.SpRequire)||t.Fight)))return {eRet:5,message:'请先完成奇遇战斗'};
 const response={...R.current(run),taskID:t.TaskID,note:{rogueCh:{}},rewardArray:{},rewardTreasure:{},booksObj:{}};
 const [kind,...ids]=String(t.rogue_drop||'0').split(',').map(Number);
 if(kind===1){const pool=ids.filter(id=>B.item[id]),id=pool.length?R.pick(pool):0;if(id)C.grant(run,1,id,1,response);}
 else if(kind===2){const pool=ids.filter(id=>B.rogue_item[id]&&!run.role.treasure[id]&&!(run.role.acquiredTreasures||[]).includes(id)),id=pool.length?R.pick(pool):0;if(id)C.grant(run,2,id,1,response);}
 else if(kind===3){const pool=ids.filter(id=>require('./skills.cjs').canLearn(run.role,B.rogue_book[id]));if(pool.length)C.grant(run,3,R.pick(pool),1,response);}
 else if(kind===4&&B.item[ids[0]])C.grant(run,1,ids[0],ids[1]||1,response);
 q.accepted=q.accepted.filter(id=>id!==t.TaskID);q.finished[t.TaskID]=Number(p.choose)||0;
 // Original completion scripts may reveal NPCs for the next task in a chain.
 for(const line of String(t.CompletionEvent).split('|')){const a=line.split(',').map(Number);if(a.length===4&&B.npc[a[3]])q.npcs.push(a[3]);}
 q.npcs=[...new Set(q.npcs)];for(const key of ['rewardArray','rewardTreasure','booksObj'])if(!Object.keys(response[key]).length)delete response[key];return response;
}
module.exports={draw,state,task,pre,reachable,battleTask,rpc};
