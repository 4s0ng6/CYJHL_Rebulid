const tables=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs');
const schedule=require('./activity-schedule.cjs');
const activity=tables.active[89],DAY=86400000;
const day=now=>Math.floor((now+8*3600000)/DAY);
const methods=new Set(['getSpringswordData','getSpringswordGiftData','getSpringswordTaskData',
  'exchangeSpringswordReward','buySpringswordGift','springswordTaskAwards']);
// Town commissions and Azure Dragon awards have no authoritative completion
// receipts in this edition. Never credit them from client task counters.
const tasks=Object.values(tables.springsword_task).filter(row=>[2,3,5].includes(Number(row.condition.split(',')[0])));
function calendar(now) {
  const w=schedule.windowFor(89,now);
  const split=w.start+activity.activebegintime[0]-activity.begintime[0];
  const phase=Number(now>=split),end=Math.min(w.end,phase?w.end:split-1);
  const grace=activity.endtime[0]-Number(tables.springsword_task[2].time.split('|')[1].split(',')[1]);
  const taskEnd=end-(end-(phase?split:w.start)>=grace?grace:0);
  return {...w,phase,taskEnd,tasksOpen:w.open && now<=taskEnd,endTime:Math.min(split-1,w.end),endTimeTwo:w.end};
}
function empty(){return {gifts:{},boxes:{},claims:{},days:[],freeDay:-1,wins:0};}
function state(role,phase){
  const history=role.springSword;
  if(history===undefined)return empty();
  if(history?.version!==1||!history.phases||typeof history.phases!=='object'||Array.isArray(history.phases))
    throw Error('水枪狂欢存档格式无效');
  const s=history.phases[phase];
  if(s===undefined)return empty();
  const counts=(obj,rows,key)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.entries(obj).every(([id,n])=>
    rows[id]&&Number.isSafeInteger(n)&&n>=0&&n<=rows[id][key]);
  if(!counts(s.gifts,tables.springsword_gift,'time')||!counts(s.boxes,tables.springsword_reward,'limit')||
    !s.claims||typeof s.claims!=='object'||Array.isArray(s.claims)||
    !Object.entries(s.claims).every(([id,n])=>tasks.some(row=>row.id===Number(id))&&Number.isSafeInteger(n)&&n>=0)||
    !Array.isArray(s.days)||!s.days.every(n=>Number.isSafeInteger(n)&&n>=0)||new Set(s.days).size!==s.days.length||
    !Number.isSafeInteger(s.freeDay)||s.freeDay< -1||!Number.isSafeInteger(s.wins)||s.wins<0)throw Error('水枪狂欢记录无效');
  return s;
}
function save(role,phase,s){
  (role.springSword||={version:1,phases:{}}).phases[phase]=s;
}
function preserve(role,before){
  if(before.springSword!==undefined&&role.springSword===undefined)role.springSword=structuredClone(before.springSword);
}
function record(role,kind,now=Date.now()){
  // A damaged campaign must not freeze login, book draws or rogue settlement.
  let w,s;
  try{w=calendar(now);if(!w.tasksOpen)return false;s=state(role,w.phase);}catch{return false;}
  const today=day(now);
  if(kind==='login'){
    if(s.days.includes(today)||s.days.length>=7)return false;
    s.days.push(today);
  }else if(kind==='book')s.freeDay=today;
  else if(kind==='win')s.wins=Math.min(3,s.wins+1);
  else throw Error('未知水枪狂欢进度');
  save(role,w.phase,s);return true;
}
function login(){
  const store=require('./store.cjs'),role=store.get(),now=Date.now();
  let w;
  try{w=calendar(now);state(role,w.phase);}catch{return;}
  if(record(role,'login',now)){store.update(r=>record(r,'login',now));return;}
  // A disabled campaign can be reopened. Recycle only after its scheduled end.
  const [item,target,ratio]=activity.mail.split(',').map(Number),count=inventory.count(role,item);
  const key='spring-sword-'+w.end;
  if(!w.enabled||now<=w.end||!Number.isSafeInteger(count)||count<=0||
      !require('./mail.cjs').canDeliver(role,key))return;
  const quantity=count*ratio;
  if(target!==4003||!inventory.canHold(target,quantity)||quantity<=0)return;
  const texts=require('./config/skills-extra.json').text;
  store.update(r=>{
    inventory.change(r,item,-count);
    (r.adminMail||={})[key]={id:key,time:now,state:0,msg:'localAdminMailTitle',email:'localAdminMailBody',
      Item:{[target]:quantity},rows:[{kind:'resource',id:'potentials',itemID:target,quantity}],
      title:texts[activity.mail_name],content:texts[activity.mail_des]};
  });
}
function taskData(s,w,now){
  const data={},today=day(now);
  for(const row of tasks){
    const [kind,goal]=row.condition.split(',').map(Number);
    const progress=kind===2?Number(s.freeDay===today):kind===3?s.days.length:s.wins;
    const claimed=kind===2?s.claims[row.id]===today:Object.hasOwn(s.claims,row.id);
    data[row.id]=[Math.min(goal,progress),claimed?2:Number(progress>=goal)];
  }
  return {tasks:w.tasksOpen?tasks.map(row=>row.id):[],springswordTaskData:data};
}
function buy(role,method,p,s){
  const gift=method==='buySpringswordGift';
  const row=(gift?tables.springsword_gift:tables.springsword_reward)[p.id],counts=gift?s.gifts:s.boxes;
  const used=counts[p.id]||0;
  if(!row||!Number.isSafeInteger(p.num)||p.num<1||used+p.num>(gift?row.time:row.limit))throw Error('购买数量超过活动限购');
  if(p.localBought!==undefined&&p.localBought!==used)throw Error('购买次数已更新，请刷新活动页');
  const maxTier=1+Math.max(0,...Object.keys(s.boxes).filter(id=>s.boxes[id]>0).map(id=>tables.springsword_reward[id].type));
  if(!gift&&row.type>maxTier)throw Error('请先兑换上一级任意奖励');
  const cost=gift?[row.cost[0]===1?1:8888,row.cost[1]]:row.cost;
  if(!inventory.pay(role,[cost],p.num))throw Error('活动兑换所需物品或货币不足');
  counts[row.id]=used+p.num;
  return gift?inventory.parse(row.item):[row.reward];
}
function rpc(method,p={}){
  if(!methods.has(method))return null;
  try{
    const store=require('./store.cjs'),now=Date.now(),w=calendar(now);
    if(!w.open)throw Error('水枪狂欢未开放');
    const role=store.get();
    if(p.roleID!==undefined&&Number(p.roleID)!==role.roleID)throw Error('角色不匹配');
    if(p.localPhase!==undefined&&p.localPhase!==w.phase)throw Error('活动已重置，请刷新后重试');
    let s=state(role,w.phase),rewardArray;
    if(!method.startsWith('get')){
      store.update(r=>{
        s=state(r,w.phase);
        let rewards;
        if(method==='springswordTaskAwards'){
          const row=tables.springsword_task[p.id];
          if(!w.tasksOpen||taskData(s,w,now).springswordTaskData[p.id]?.[1]!==1)throw Error('当前无可领取的任务奖励');
          s.claims[row.id]=day(now);rewards=[row.reward];
        }else rewards=buy(r,method,p,s);
        rewardArray={};
        for(const [id,base]of rewards){
          const n=base*(method==='springswordTaskAwards'?1:p.num);
          if(!tables.item[id]||!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(inventory.count(r,id)+n))throw Error('活动奖励无效');
          inventory.change(r,id,n);rewardArray[id]=(rewardArray[id]||0)+n;
        }
        save(r,w.phase,s);
      });
    }
    const progress=taskData(s,w,now);
    return {eRet:1,endTime:w.endTime,endTimeTwo:w.endTimeTwo,isReset:w.phase,isTasks:Number(w.tasksOpen),
      activeRed:{89:Number(w.tasksOpen&&Object.values(progress.springswordTaskData).some(row=>row[1]===1))},
      taskEndTimes:[w.taskEnd],springswordRewardData:s.boxes,springswordGiftData:s.gifts,...progress,...(rewardArray?{rewardArray}:{})};
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc,record,login,preserve};
