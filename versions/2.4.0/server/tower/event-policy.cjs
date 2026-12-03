// A story is available when every stage has its original reward data.
const B=require('../config/battle-config.json').tables,T=require('../config/tables.json');
const tasks=Object.values(B.tasknew).filter(t=>/(?:^|\|)18,\d+,/.test(t['Pre-Require']));
const incompleteChains=new Set(tasks.filter(t=>t.Reward&&!T.drop[t.Reward]).map(t=>t.Chain));
const blockedTasks=new Set(),blockedEvents=new Set();
for(const task of tasks)if(incompleteChains.has(task.Chain)){
  blockedTasks.add(task.TaskID);
  for(const match of task['Pre-Require'].matchAll(/(?:^|\|)18,(\d+),/g))blockedEvents.add(Number(match[1]));
}
for(const event of Object.values(B.lh_event))if(event.type===3&&event.parameter.some(id=>blockedEvents.has(id))){
  blockedEvents.add(event.id);for(const id of event.parameter)blockedEvents.add(id);
}
const enabled=id=>!!B.lh_event[id]&&!blockedEvents.has(Number(id));
const taskEnabled=id=>!blockedTasks.has(Number(id));
module.exports={enabled,taskEnabled};
