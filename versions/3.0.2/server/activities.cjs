const schedule = require('./activity-schedule.cjs');
const tables=require('./config/battle-config.json').tables;
const {active_order,jacklantern_active:lamps,jacklantern_active_cycle:cycles,handbell_active:bells}=tables;
const {amount,grant}=require('./fixed-gift-transaction.cjs');
const inventory=require('./gameplay-inventory.cjs'),crypto=require('node:crypto');
const constants=require('./config/constants.json');
const day=now=>Math.floor((now+28800000)/86400000);
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const festivalKeys={97:'lanternFair',98:'newYearBells'};
function balance(role,id){
  const n=amount(role,id);
  if(!natural(n))throw Error('活动物品记录异常，已保留存档');
  return n;
}
function pick(rows){
  let ticket=crypto.randomInt(rows.reduce((sum,r)=>sum+r.weight,0));
  for(const row of rows)if((ticket-=row.weight)<0)return row;
  throw Error('活动奖池无效');
}
function choices(ids,selection,key,table){
  return Array.isArray(selection)&&selection.length===ids.length&&ids.every((id,i)=>
    natural(selection[i])&&selection[i]<inventory.parse(table[id][key]).length);
}
function validRound(round,index,rounds){
  if(!round||!choices([1,2,3],round.selected,'reward'+(index+1),lamps)||
     !Array.isArray(round.lit)||round.lit.length!==16||
     !round.lit.every(id=>id===0||natural(id)&&id>=2&&lamps[id]))return false;
  const lit=round.lit.filter(Boolean);
  return new Set(lit).size===lit.length&&(index===rounds.length-1||lit.includes(2));
}
function progress(rounds,type){
  return rounds.filter(r=>type===1?r.lit.includes(2):!r.lit.includes(0)).length;
}
function festivalState(role,id){
  const saved=role[festivalKeys[id]];
  if(saved===undefined)return {version:1,serial:0,...(id===97?{rounds:[],claimed:[]}:
    {day:0,today:0,misses:0,selected:[]})};
  if(saved?.version!==1||!natural(saved.serial)||(id===97?
    !Array.isArray(saved.rounds)||saved.rounds.length>20||!saved.rounds.every(validRound)||
    !Array.isArray(saved.claimed)||new Set(saved.claimed).size!==saved.claimed.length||
    !saved.claimed.every(i=>natural(i)&&cycles[i]&&progress(saved.rounds,cycles[i].type)>=cycles[i].complete):
    !natural(saved.day)||!natural(saved.today)||!natural(saved.misses)||saved.misses>=constants[607]||
    !Array.isArray(saved.selected)||saved.selected.length&&!choices([2,3,4,5],saved.selected,'reward',bells)))
    throw Error('活动进度异常，已保留原数据');
  return saved;
}
function light(role,s,p,awards){
  if(p.action==='claim'){
    const row=cycles[p.cycle];
    if(!natural(p.cycle)||!row||s.claimed.includes(row.id)||progress(s.rounds,row.type)<row.complete)
      throw Error('未达到领取条件或已领取');
    s.claimed.push(row.id);awards.push(row.reward);return;
  }
  const round=p.round,key='reward'+round;
  if(!natural(round)||round<1||round>20||round>s.rounds.length+1)throw Error('轮次无效');
  const current=s.rounds[round-1];
  if(p.action==='lock'){
    if(current||round>1&&!s.rounds[round-2].lit.includes(2)||!choices([1,2,3],p.selected,key,lamps))
      throw Error('请先点亮上轮金色南瓜灯，并确认本轮自选奖励');
    s.rounds.push({selected:p.selected.slice(),lit:Array(16).fill(0)});
    return;
  }
  if(!current||p.action!=='light'||!['one','gold','all'].includes(p.mode))throw Error('请先锁定本轮奖励');
  const {lit,selected}=current;
  const one=p.mode==='one';
  if(one&&(!natural(p.slot)||lit[p.slot]!==0)||!lit.includes(0)||p.mode==='gold'&&lit.includes(2))
    throw Error('该南瓜灯已点亮或位置无效');
  const available=balance(role,10932);
  if(!available)throw Error('南瓜火柴不足');
  // Draw one of the remaining 16 lamps by weight, without replacement.
  const award=id=>inventory.parse(lamps[id][key])[id<=3?selected[id-1]:0];
  do{
    const row=pick(Object.values(lamps).filter(r=>r.weight>0&&!lit.includes(r.id)));
    lit[one?p.slot:lit.indexOf(0)]=row.id;
    awards.push(award(row.id));
    if(one||p.mode==='gold'&&row.id===2)break;
  }while(lit.includes(0)&&awards.length<available);
  inventory.change(role,10932,-awards.length);
  if(!lit.includes(0))awards.push(award(1));
}
function ring(role,s,p,awards,now){
  if(p.action!=='ring'||![1,5].includes(p.count)||balance(role,10980)<p.count)throw Error('请选择有效次数并检查摇铃绳');
  if(s.day>day(now))throw Error('摇铃日期异常');
  if(s.day!==day(now)){s.day=day(now);s.today=0;}
  const custom=p.selected!==undefined;
  if(custom&&(!balance(role,10982)||!choices([2,3,4,5],p.selected,'reward',bells)))throw Error('请检查摇铃槌和自选奖励');
  if(custom)s.selected=p.selected.slice();
  inventory.change(role,10980,-p.count);
  for(let i=0;i<p.count;i++){
    const row=s.misses+1===constants[607]?bells[1]:pick(Object.values(bells));
    const pool=inventory.parse(row.reward);
    // The six tiers have official weights. Within each unselected tier
    // the original text only gives the range, so draw uniformly.
    const index=custom&&row.customize?s.selected[row.id-2]:pool.length===1?0:crypto.randomInt(pool.length);
    awards.push(pool[index]);
    s.misses=row.id===1?0:s.misses+1;
    if(!natural(++s.today))throw Error('摇铃次数异常');
    if(s.today===constants[608])awards.push(inventory.parse(bells[6].reward)[0]);
  }
}
function festival(p){
  try{
    const store=require('./store.cjs'),role=store.get(),id=p.activity,now=Date.now();
    if(![97,98].includes(id)||p.roleID!==role.roleID||role.creationPending)throw Error('角色或活动不匹配');
    const w=schedule.playWindow(id,now),period=w.start+'/'+w.end;
    if(!w.open)throw Error('活动未开放');
    function view(r,s){
      return {eRet:1,activity:id,period,playing:w.playing,playEnd:w.playEnd,state:s,
        balance:balance(r,id===97?10932:10980),...(id===98?{hammer:balance(r,10982)>0,
        today:s.day===day(now)?s.today:0,guarantee:constants[607],bonus:constants[608]}:{})};
    }
    if(p.action==='view')return view(role,festivalState(role,id));
    if(!w.playing||p.period!==period)throw Error('本期玩法已结束或排期已变化');
    let response;
    store.update(r=>{
      const s=festivalState(r,id),awards=[];
      if(p.serial!==s.serial||!natural(++s.serial))throw Error('进度已变化，请重新打开活动');
      if(id===97)light(r,s,p,awards);else ring(r,s,p,awards,now);
      const rewardArray=inventory.costs(awards);
      if(awards.length)grant(r,rewardArray);
      r[festivalKeys[id]]=s;
      response={...view(r,s),rewardArray};
    });
    return response;
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
function closeFestival(id,now){
  const store=require('./store.cjs'),role=store.get(),w=schedule.windowFor(id,now);
  if(!w.enabled||now<=w.end)return;
  const row=tables.active[id],remove=inventory.parse(row.delItem).map(([,item])=>[item,balance(role,item)]);
  if(!remove.some(([,n])=>n))return;
  festivalState(role,id);
  let mail;
  if(id===98){
    const [source,target,ratio]=row.mail.split(',').map(Number);
    const quantity=balance(role,source)*ratio,key='handbell-'+w.end;
    if(quantity){
      if(target!==4003||!inventory.canHold(target,quantity)||!require('./mail.cjs').canDeliver(role,key))return;
      const {text}=require('./config/skills-extra.json');
      mail={id:key,time:now,state:0,msg:'localAdminMailTitle',email:'localAdminMailBody',
        Item:{[target]:quantity},rows:[{kind:'resource',id:'potentials',itemID:target,quantity}],
        title:text[row.mail_name],content:text[row.mail_des]};
    }
  }
  store.update(r=>{
    if(mail)(r.adminMail||={})[mail.id]=mail;
    for(const [item,n]of remove)if(n)inventory.change(r,item,-n);
  });
}
const nativePages = new Set([6,19,35,60,72,80,81,82,85,89,95,96]);
function login() {
  if (require('./store.cjs').get().creationPending) return;
  require('./spring-sword.cjs').login();
  require('./lunar-palace.cjs').login();
  require('./koi-activity.cjs').login();
  for(const id of [97,98]){
    try{closeFestival(id,Date.now());}catch{/* Keep malformed or uncommitted records for a later login. */}
  }
}
function preserve(role,before) {
  for (const key of ['springActivity','torchActivity','bookmarkActivity','koiActivity','lunarPalace','festivalExchange','goldLottery','spreadFirePack','plumPile','lotteryRebate','templeSigns',...Object.values(festivalKeys)])
    if (before[key] !== undefined && role[key] === undefined) role[key]=structuredClone(before[key]);
}
function state(role, now = Date.now()) {
  const sign = require('./sign-in.cjs').activity(role,now);
  const activityList = [...sign.activityList];
  if (require('./inn-rules.cjs').campaign(now)) activityList.push(38);
  let entries;
  try { entries = schedule.editor(now).entries; }
  catch { return {...sign,activityList,paySign:[],localActivityMenus:[],localScheduleError:'限时活动排期无法读取'}; }
  for (const id of nativePages) {
    if (id === 19 || !schedule.windowFor(id,now)?.open) continue;
    if (id === 35) {
      const first = role.localShop?.newcomerStart, day = require('./shop-catalog.cjs').day;
      if (first !== undefined && (!Number.isSafeInteger(first) || day(now) < day(first) || day(now)-day(first) >= 7)) continue;
    }
    activityList.push(id);
  }
  for (const id of [1,27,65,26,9,10]) if (entries.some(row=>row.id===id && row.open)) activityList.push(id);
  const localActivityMenus = Object.values(active_order).filter(row => nativePages.has(row.active) &&
    activityList.includes(row.active)).map(row => row.number);
  if (entries.some(row=>row.open)) localActivityMenus.push(1005);
  const timedGifts=entries.find(row=>row.id===11 && row.open);
  return {...sign,activityList,localActivityMenus,localWeatherWindow:schedule.weatherWindow(now),paySign:timedGifts ? [1,1,timedGifts.end] : [],
    transGiftShow:require('./spread-fire-pack.cjs').red(role,now)};
}
function rpc(method,p) {
  if(method==='localFestivalAction')return festival(p);
  for (const feature of ['./temple-signs.cjs','./spring-activity.cjs','./torch-activity.cjs','./spring-sword.cjs','./spread-fire-pack.cjs','./lottery-rebate.cjs',
    './bookmark-activity.cjs','./koi-activity.cjs','./lunar-palace.cjs','./festival-exchange.cjs','./gold-lottery.cjs','./plum-pile.cjs']) {
    const result = require(feature).rpc(method,p);
    if (result) return result;
  }
  if (!['getAllActivity','getActivityCounts'].includes(method)) return null;
  const now = Date.now(), role = require('./store.cjs').get(), data = state(role,now);
  if (data.localScheduleError) return {eRet:0,localUnsupported:true,message:data.localScheduleError,...data};
  if (method === 'getAllActivity') return {eRet:1,...data,activityShows:[0,0]};
  const {giftActivityIds=[]} = require('./shop-catalog.cjs');
  const exchanges=require('./festival-exchange.cjs').shopByActivity;
  const localActivitySchedule = schedule.editor(now).entries.filter(row=>row.open).map(row => ({
    id:row.id,name:row.name,end:row.end,exchange:exchanges.get(row.id) || 0,forecast:row.id===26,temple:row.id===9 || row.id===10,
    festival:Object.hasOwn(festivalKeys,row.id)&&schedule.playWindow(row.id,now).playing,
    rebate:row.id===65,menu:Object.values(active_order).find(entry=>entry.active === row.id && data.localActivityMenus.includes(entry.number))?.number || 0,
    store:giftActivityIds.includes(row.id) ? 'gift' : [49,63].includes(row.id) ? 'gold' :
      row.id===73 ? 'anniversary' : row.id===86 ? 'treasures' : row.id===11 ? 'timed' : undefined,
  }));
  return {...require('./sign-in.cjs').view(role,now),...data,localActivitySchedule,dataArr:{}};
}
module.exports = {state,rpc,preserve,login};
