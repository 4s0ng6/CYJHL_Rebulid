const crypto=require('node:crypto');
const tables=require('./config/battle-config.json').tables;
const inv=require('./gameplay-inventory.cjs'),schedule=require('./activity-schedule.cjs');
const board=tables.moonstep_active,cycles=tables.moonstep_active_cycle,tasks=tables.moonstep_active_task;
const activity=tables.active[95],DAY=86400000,methods=new Set(['getMoonstepData','getMoonstepTaskData',
  'flingMoonstep','receiveMoonstepCycleAward','moonstepTaskAwards']);
function windowAt(now){
  const w=schedule.windowFor(95,now),grace=activity.endtime[0]-activity.activeendtime[0];
  const endTime=w.end-(w.end-w.start>=grace?grace:0);
  return {...w,endTime,playing:w.open&&now<=endTime};
}
const validInt=n=>Number.isSafeInteger(n)&&n>=0;
const ids=(values,table)=>Array.isArray(values)&&values.every(id=>Number.isInteger(id)&&Object.hasOwn(table,id))&&new Set(values).size===values.length;
function state(role){
  if(role.lunarPalace===undefined)return {version:1,grid:1,laps:0,turn:0,days:[],claimedTasks:[],claimedCycles:[]};
  const s=role.lunarPalace;
  if(s?.version!==1||!Number.isInteger(s.grid)||!board[s.grid]||!validInt(s.laps)||!validInt(s.turn)||
    !Array.isArray(s.days)||!s.days.every(validInt)||s.days.length>7||new Set(s.days).size!==s.days.length||
    !ids(s.claimedTasks,tasks)||!ids(s.claimedCycles,cycles))throw Error('月宫拾阶记录无效，已保留原数据');
  return s;
}
function login(){
  const store=require('./store.cjs'),role=store.get(),now=Date.now(),today=Math.floor((now+8*3600000)/DAY);
  let w,s;
  try{w=windowAt(now);s=state(role);}catch{return;}
  if(w.playing && !s.days.includes(today) && s.days.length<7){
    store.update(r=>{const saved=state(r);saved.days.push(today);r.lunarPalace=saved;});
  }else if(w.enabled&&now>w.end){
    const expired=activity.delItem.split('|').map(value=>Number(value.split(',')[1]));
    if(expired.some(id=>inv.count(role,id)>0))store.update(r=>{for(const id of expired)inv.change(r,id,-inv.count(r,id));});
  }
}
function view(s,w){
  const moonstepTaskData={},receiveTasks=[];
  for(const row of Object.values(tasks)){
    const progress=Math.min(s.days.length,row.condition);
    const status=s.claimedTasks.includes(row.id)?2:Number(progress===row.condition&&w.playing);
    moonstepTaskData[row.id]=[progress,status];if(status===1)receiveTasks.push(row.id);
  }
  const cycleReady=w.playing&&Object.values(cycles).some(r=>r.complete<=s.laps&&!s.claimedCycles.includes(r.id));
  return {eRet:1,endTime:w.endTime,endTimeTwo:w.end,localLunarTurn:s.turn,receiveTasks,moonstepTaskData,
    activeRed:{95:Number(!!receiveTasks.length||cycleReady)},moonstepData:{g:s.grid,l:s.laps,cd:s.claimedCycles}};
}
function weighted(choices){
  let ticket=crypto.randomInt(choices.reduce((sum,row)=>sum+row[2],0));
  for(const row of choices){ticket-=row[2];if(ticket<0)return row;}
}
function roll(role,s,p){
  if(s.turn!==p.localLunarTurn)throw Error('棋盘位置已更新，请重新打开活动');
  const type=p.isAutoDice;
  if(![1,2].includes(type)||!Number.isSafeInteger(p.stepCount)||type===1&&p.stepCount!==0||
    type===2&&(p.stepCount<1||p.stepCount>6))throw Error('骰子点数不合法');
  if(!inv.pay(role,[[type===1?10918:10919,1]]))throw Error('骰子不足');
  const step=type===1?crypto.randomInt(1,7):p.stepCount,final=s.grid-1+step;
  const size=Object.keys(board).length,spec={moveActions:[step]},rewards=[];
  if(final>=size){
    if(!Number.isSafeInteger(s.laps+1))throw Error('圈数过大');
    s.laps++;
    rewards.push(board[1].condition.split(',').map(Number).slice(0,2));
  }
  s.grid=1+final%size;
  let cell=board[s.grid];
  if(cell.type===4){
    const [direction,distance]=weighted(cell.condition.split('|').map(value=>value.split(',').map(Number)));
    const drift=direction===1?distance:-distance;
    spec.eventMoveActions=[[drift]];
    // This board's movement tile is 12, its six destinations are ordinary tiles 9–15.
    s.grid+=drift;cell=board[s.grid];
  }
  const choices=cell.condition.split('|').map(value=>value.split(',').map(Number));
  if(cell.type===2){
    const [id,n]=choices[0];
    rewards.push([id,n*(inv.count(role,10920)>0?2:1)]);
  }else if(cell.type===3){
    const eligible=choices.filter((r,i)=>i===choices.length-1||s.laps<r[3]),choice=weighted(eligible);
    rewards.push(choice.slice(0,2));spec.randomAwardLenth=eligible.length;spec.awardIndex=choices.indexOf(choice);
  }else if(cell.type!==1)throw Error('月宫格子类型尚未支持');
  if(!Number.isSafeInteger(++s.turn))throw Error('棋盘回合数过大');
  return {spec,rewards};
}
function rpc(method,p={}){
  if(!methods.has(method))return null;
  try{
    const now=Date.now(),w=windowAt(now),store=require('./store.cjs'),role=store.get();
    if(p.roleID!==undefined&&Number(p.roleID)!==role.roleID)throw Error('角色不匹配');
    if(!w.open)throw Error('月宫拾阶未开放');
    if(method.startsWith('get'))return view(state(role),w);
    if(!w.playing)throw Error('棋盘已结束，请前往星砂商店兑换');
    let response;
    store.update(r=>{
      const s=state(r);let rewards,spec={};
      if(method==='flingMoonstep')({spec,rewards}=roll(r,s,p));
      else if(method==='receiveMoonstepCycleAward'){
        const row=cycles[p.id];
        if(!row||row.complete>s.laps||s.claimedCycles.includes(row.id))throw Error('当前无法领取圈数奖励');
        rewards=[row.reward];s.claimedCycles.push(row.id);
      }else{
        const row=tasks[p.id];
        if(!row||row.condition>s.days.length||s.claimedTasks.includes(row.id))throw Error('当前无法领取登录任务奖励');
        rewards=inv.parse(row.reward);s.claimedTasks.push(row.id);
      }
      const rewardArray={};
      for(const [id,n]of rewards){
        if(!tables.item[id]||!Number.isSafeInteger(n)||n<=0||!Number.isSafeInteger(inv.count(r,id)+n))throw Error('月宫拾阶奖励无效');
        inv.change(r,id,n);rewardArray[id]=(rewardArray[id]||0)+n;
      }
      r.lunarPalace=s;response={...view(s,w),...spec,rewardArray};
    });
    return response;
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc,login};
