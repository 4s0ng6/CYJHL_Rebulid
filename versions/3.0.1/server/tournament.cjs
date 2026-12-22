const {highestSkillLevel}=require('./martial-evaluation.cjs');
const fs=require('node:fs'),path=require('node:path');
const store=require('./store.cjs'),rt=require('./battle-runtime.cjs');
const file=path.join(store.dir,'tournament.json');
let state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{enabled:false,roleIDs:[],rounds:[],matches:[],applied:[],entered:{}};
// Battle rooms live in memory. Restart interrupted fixtures as pending, without
// awarding a fictitious winner; both players must enter again before the deadline.
let interrupted=false;const recovered=structuredClone(state);
for(const match of recovered.matches)if(match.status==='playing'){match.status='pending';delete match.roomID;match.awaitingReload=true;interrupted=true;}
if(interrupted){recovered.entered={};save(recovered);}
const player=id=>store.withGlobal(()=>store.withRole(id,()=>store.get()));
function save(next){
  next.revision=(state.revision??0)+1;
  if(!Number.isSafeInteger(next.revision))throw Error('赛事修订号无效');
  fs.writeFileSync(file+'.tmp',JSON.stringify(next));
  const descriptor=fs.openSync(file+'.tmp','r+');try{fs.fsyncSync(descriptor);}finally{fs.closeSync(descriptor);}
  fs.renameSync(file+'.tmp',file);state=next;
}
function change(fn){const next=structuredClone(state);fn(next);save(next);}
function view(){return {revision:0,...structuredClone(state)};}
function participating(id){
  return state.enabled && state.roleIDs.includes(id) && state.matches.some(m=>['pending','playing'].includes(m.status));
}
function checkRevision(revision){
  if(revision!==(state.revision??0))throw Object.assign(Error('赛事报名、签表或结果已变化，请重新读取后确认'),{code:'STALE_TOURNAMENT'});
  if(state.matches.some(m=>m.status==='playing'))throw Error('有正在进行的淘汰赛，不能重排或暂停');
}
function toggle({revision,enabled}){
  checkRevision(revision);
  if(typeof enabled!=='boolean'||!state.matches.length)throw Error('请先生成签表');
  if(enabled){
    const eligible=new Set(store.globalList({createdOnly:true}).map(row=>row.roleID));
    if(state.roleIDs.some(id=>!eligible.has(id)))throw Error('参赛角色已删除，请移除缺席角色后重新生成签表');
  }
  if(enabled!==state.enabled)change(next=>{next.enabled=enabled;});
  return view();
}
function configure(data,players=store.globalList({createdOnly:true})){
  checkRevision(data.revision===undefined?(state.revision??0):data.revision);
  const ids=data.roleIDs;
  const eligible=new Set(players.map(row=>row.roleID));
  if(!Array.isArray(ids)||ids.length<2||ids.length>32||new Set(ids).size!==ids.length||ids.some(id=>!eligible.has(id)))throw Error('参赛名单须为 2～32 名不同的现有角色');
  const first=8-Math.ceil(Math.log2(ids.length));
  let end=Number(data.signupEnd),start=Number(data.signupStart);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start)throw Error('报名起止时间无效');
  if(data.enabled!==undefined&&typeof data.enabled!=='boolean')throw Error('赛事开关无效');
  const automatic=data.schedule!==undefined;
  if(automatic&&(!data.schedule||data.rounds!==undefined))throw Error('请选择一种排期方式');
  const rounds=automatic?require('../admin/tournament-plan.js')(ids.length,end,data.schedule):data.rounds;
  if(!Array.isArray(rounds)||rounds.length!==8-first)throw Error('请设置每一轮比赛时间');
  for(let i=0;i<rounds.length;i++){
    const row=rounds[i];
    if(row?.round!==first+i||!Number.isSafeInteger(row.start)||!Number.isSafeInteger(row.end)||row.start<end||row.end<=row.start)throw Error('各轮须依次开始，且不能与报名或上一轮重叠');
    end=row.end;
  }
  const size=2**Math.ceil(Math.log2(ids.length)),slots=[...ids,...Array(size-ids.length).fill(0)],matches=[];
  let previous=[];
  for(const row of rounds){
    const count=size/2**(row.round-first+1),current=[];
    for(let i=0;i<count;i++){
      const id=`${row.round}-${i+1}`;
      matches.push({id,round:row.round,start:row.start,end:row.end,a:row.round===first?slots[2*i]:previous[2*i],b:row.round===first?slots[2*i+1]:previous[2*i+1],status:'pending',winner:0,recordID:0});current.push(id);
    }
    previous=current;
  }
  const schedule=automatic?{durationMinutes:data.schedule.durationMinutes,breakMinutes:data.schedule.breakMinutes}:undefined;
  save({enabled:data.enabled!==false,signupStart:start,signupEnd:Number(data.signupEnd),roleIDs:[...ids],
    ...(automatic?{schedule}:{}),rounds:structuredClone(rounds),matches,applied:[],entered:{},season:(state.season||0)+1});return view();
}
function resolve(slot){return typeof slot==='number'?slot:state.matches.find(m=>m.id===slot)?.winner||0;}
function ready(slot){return typeof slot==='number'||['done','void'].includes(state.matches.find(m=>m.id===slot)?.status);}
function currentRound(){return state.rounds.find(r=>Date.now()<r.end)||state.rounds.at(-1);}
function signData(role){return {roleUniqueId:role.roleID,roleName:role.baseValueAy[1],roleSex:role.baseValueAy[3],roleLevel:highestSkillLevel(role),roleRound:require('./progression.cjs').cycle(role)[0],avgPower:require('./martial-evaluation.cjs').level(role),serverId:role.serverID||1,linkId:role.roleID,timeStamp:Date.now(),sign:'local',awardUrl:''};}
function canEdit(){return !state.matches.some(m=>m.status==='playing')&&(!currentRound()||Date.now()<currentRound().start-180000);}
function rpc(method,p){
  if(!['wuLinAssemblyApplyReq','jionWuLinPkServer','cancelWulinPk','getwulinArenaData','uploadPlayerArenaData','enterWuLinElimination'].includes(method))return null;
  if(!state.enabled)return {eRet:2,message:'武林大会尚未排期'};
  const role=store.get(),sign=signData(role);
  if(method==='wuLinAssemblyApplyReq'){
    if(!state.roleIDs.includes(role.roleID))return {eRet:2,message:'本届参赛名单中没有该角色'};
    if(!state.applied.includes(role.roleID)){if(Date.now()<state.signupStart||Date.now()>=state.signupEnd)return {eRet:2,message:'当前不在报名时间内'};change(next=>next.applied.push(role.roleID));}
    return {eRet:1,uid:role.roleID,roleName:sign.roleName,roleLevel:sign.roleLevel,roleRound:sign.roleRound,zhrhLevel:0,sign:'local',awardUrl:''};
  }
  if(method==='jionWuLinPkServer')return {eRet:1,signData:sign,newAcc:role.baseValueAy[0]};
  if(method==='cancelWulinPk')return {eRet:1};
  if(method==='enterWuLinElimination'){
    const match=state.matches.find(m=>m.status==='pending'&&[resolve(m.a),resolve(m.b)].includes(role.roleID)&&Date.now()>=m.start-300000&&Date.now()<(m.awaitingReload?m.end:m.start));
    if(!match)return {eRet:2,message:'当前没有可进入的淘汰赛'};
    if(!state.applied.includes(role.roleID))return {eRet:2,message:'请先完成报名'};
    if(state.entered[role.roleID]!==match.id)change(next=>{next.entered[role.roleID]=match.id;});tick();
    return {eRet:1,matchID:match.id,startTime:match.start,endTime:match.end};
  }
  if(method==='getwulinArenaData'){
    const loadout=role.wulinLoadout||{PlayerWeapToSkill:role.WeapToSkill,PlayerEquipments:role.equipments,skillGraspData:role.skillGrasp};
    return {eRet:1,playerArenaData:{...loadout,skillGraspData:require('./grasp-policy.cjs').publicGrasp(loadout.skillGraspData)}};
  }
  if(!canEdit())return {eRet:2,message:'开赛前 3 分钟至比赛结束期间不能调整配置'};
  const {skillments,equipments,skillKnack}=p;
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  if(!object(skillments)||!object(equipments)||!object(skillKnack))return {eRet:2};
  for(const [type,id]of Object.entries(skillments))if(!/^[1-9]$/.test(type)||id&&(!Number.isSafeInteger(id)||!role.skillMap[id]||role.skillMap[id][0]<=0||require('./config/tables.json').skill[id]?.Type!==Number(type)))return {eRet:2};
  const equipped=new Set();
  for(const [slot,id]of Object.entries(equipments)){
    if(!/^[1-9]$/.test(slot))return {eRet:2};
    if(!id)continue;
    // Native adjustment permits combat equipment only, not fashion slots.
    const eq=Number.isSafeInteger(id)&&require('./systems.cjs').getEquip(role,id);
    if(Number(slot)>=8||!eq?.item||eq.item.EquipType!==Number(slot)||equipped.has(id))return {eRet:2};
    equipped.add(id);
  }
  for(const [id,slots]of Object.entries(skillKnack)){
    if(!require('./skill-knack-rules.cjs').validateSlots(role,id,slots))return {eRet:2};
  }
  store.update(r=>{
    const policy=require('./grasp-policy.cjs');
    const data=structuredClone(r.skillGrasp||{skillGrasp:{},knackBag:[]});
    for(const [id,row] of Object.entries(data.skillGrasp)){
      if(skillKnack[id]) row.slot=skillKnack[id].slice();
      else if(!policy.tables().skill_quality[id] && r.wulinLoadout?.skillGraspData?.skillGrasp?.[id])
        row.slot=structuredClone(r.wulinLoadout.skillGraspData.skillGrasp[id].slot);
    }
    r.wulinLoadout={PlayerWeapToSkill:structuredClone(skillments),PlayerEquipments:structuredClone(equipments),skillGraspData:data};
  });
  return {eRet:1};
}
function calendar(){
  if(!state.enabled)return {type:0,WuLinMatchConfigList:[]};
  const base={season:state.season,type:1,report_reward:0,report_reward2:0,text_qualified:'本届仅举行淘汰赛，参赛与对阵名单由服主设定。'};
  const rows=[{...base,MatchType:1,OpMatchttime:state.signupStart/1000,EdMatchtime:state.signupEnd/1000}];
  for(let round=3;round<=7;round++){
    const time=state.rounds.find(r=>r.round===round),fallback=state.rounds[0];
    rows.push({...base,MatchType:round,enabled:!!time,OpMatchttime:(time?.start??fallback.start)/1000,EdMatchtime:(time?.end??fallback.start)/1000});
  }
  return {type:1,WuLinMatchConfigList:rows};
}
function face(id){
  if(!id)return '';
  const role=player(id),entity=rt.player(role);
  return JSON.stringify(require('./cross-match.cjs').appearance(role,entity));
}
function subtitle(action,p){
  const replay=require('./pvp-records.cjs').subtitle(action,p,'tournament');if(replay)return replay;
  if(action==='see_wu_lin_assembly_match_time')return {proto:action,...calendar()};
  if(action==='see_wu_lin_assembly_apply_info'){
    const id=Number(store.roleID()),applied=state.applied.includes(id);
    const playing=state.enabled&&applied&&state.matches.some(m=>['pending','playing'].includes(m.status)&&[resolve(m.a),resolve(m.b)].includes(id));
    // Native WuLinAssemblyModel.isPlayer requires match_step === 1.
    return {proto:action,applied,now_ts:Math.floor(Date.now()/1000),match_step:Date.now()<state.signupEnd?0:playing?1:2,self_left_count:0,max_count:0,reMatch:false};
  }
  if(action==='see_wu_lin_assembly_eliminate'){
    const round=Number(typeof p==='object'?p.type??p.matchType??p.MatchType:p);
    const labels=new Map(store.globalList({createdOnly:true}).map(r=>[r.roleID,r.serverShortName+'_'+r.name]));
    const name=id=>id?(labels.get(id)||'已删除角色 #'+id):'轮空';
    const queue=state.matches.filter(m=>m.round===round).map(m=>{
      const a=resolve(m.a),b=resolve(m.b);
      return {battle_id:m.recordID,room_id:m.roomID||0,status:m.status==='playing'?1:m.status==='done'?6:m.status==='void'?5:0,look_face_a:labels.has(a)?face(a):'',look_face_b:labels.has(b)?face(b):'',rank_a:0,rank_b:0,role_id_name_a:name(a),role_id_name_b:name(b),unique_role_id_a:a,unique_role_id_b:b,winner_unique_role_id:m.winner,round_count:1,is_ai_a:false,is_ai_b:false};
    });
    return {proto:action,queue:{Queue:queue}};
  }
  return {proto:action,eRet:0,message:'本届采用无积分赛的淘汰赛制'};
}
function finish(id,winner,recordID=0){
  const m=state.matches.find(m=>m.id===id);if(!m||['done','void'].includes(m.status))return;
  if(winner&&![resolve(m.a),resolve(m.b)].includes(winner))throw Error('比赛胜者不在当前对阵中');
  change(next=>{const match=next.matches.find(row=>row.id===id);match.status=winner?'done':'void';match.winner=winner;match.recordID=recordID;});
}
function invalidateBattle(id,roomID){
  const match=state.matches.find(m=>m.id===id);
  if(!match||match.status!=='playing'||match.roomID!==roomID)return false;
  const draft=structuredClone(state),next=draft.matches.find(m=>m.id===id);
  next.status='pending';delete next.roomID;next.awaitingReload=true;
  for(const roleID of [resolve(match.a),resolve(match.b)])delete draft.entered[roleID];
  save(draft);return true;
}
function snapshot(id){const role=structuredClone(player(id)),loadout=role.wulinLoadout;if(loadout){role.WeapToSkill=loadout.PlayerWeapToSkill;role.equipments=loadout.PlayerEquipments;role.skillGrasp=loadout.skillGraspData;}return rt.snapshot(role);}
function tick(){return store.withGlobal(tickGlobal);}
function tickGlobal(){
  if(!state.enabled)return;
  for(const m of state.matches){
    if(m.status==='playing'){if(Date.now()>=m.end)require('./pvp.cjs').expireTournament(m.roomID);continue;}
    if(m.status!=='pending'||Date.now()<m.start||!ready(m.a)||!ready(m.b))continue;
    const a=resolve(m.a),b=resolve(m.b),ws=require('./websocket.cjs');
    const ca=a&&state.applied.includes(a)&&state.entered[a]===m.id?ws.getClient(a):null,cb=b&&state.applied.includes(b)&&state.entered[b]===m.id?ws.getClient(b):null;
    if(!a||!b){finish(m.id,a||b);continue;}
    if(m.awaitingReload&&Date.now()<m.end&&(!ca||!cb))continue;
    if(Date.now()>=m.end||!ca&&!cb){finish(m.id,0);continue;}
    if(!ca||!cb){finish(m.id,ca?a:b);continue;}
    if(require('./pvp.cjs').rooms.has(a)||require('./pvp.cjs').rooms.has(b)){finish(m.id,0);continue;}
    require('./pvp.cjs').match(ca,cb,10,false,{tournament:m.id,attack:snapshot(a),enemy:snapshot(b),beforePublish(room){
      change(next=>{const match=next.matches.find(row=>row.id===m.id);match.status='playing';delete match.awaitingReload;match.roomID=room.id;});
    }});
  }
}
function handle(c,name,p){
  if(name==='WuLinAssemblyApplyReq'){const result=store.withRole(c.roleID,()=>rpc('wuLinAssemblyApplyReq',{}));c.send('WuLinAssemblyApplyRes',result.eRet===1?{}:{error:10435});return true;}
  if(name==='WuLinAssemblyMatchReq'||name==='WuLinAssemblyMatchCancelReq'){c.send(name.replace('Req','Res'),{error:10435});return true;}
  if(name==='LeaveWuLinAssemblySceneReq'){if(state.entered[c.roleID])change(next=>{delete next.entered[c.roleID];});c.send('LeaveWuLinAssemblySceneRes',{});return true;}
  return false;
}
setInterval(tick,1000).unref();
module.exports={view,configure,toggle,participating,rpc,subtitle,handle,tick,finish,calendar,invalidateBattle};
