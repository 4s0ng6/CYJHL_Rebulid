const {highestSkillLevel}=require('./martial-evaluation.cjs');
const store=require('./store.cjs'),social=require('./online-social.cjs');
function ordered(score,filter=()=>true){return social.players().filter(filter).sort((a,b)=>score(b)-score(a)||a.roleID-b.roleID);}
function localStats(role){
 const value=role.localPvp;
 if(value===undefined)return {version:1,wins:0,losses:0,draws:0,streak:0};
 if(!value||value.version!==1||['wins','losses','draws','streak'].some(key=>!Number.isSafeInteger(value[key])||value[key]<0)||value.streak>value.wins)throw Error('本服切磋统计无效，已保留原数据');
 return structuredClone(value);
}
function fightRows(scope,filter=()=>true){
 const cross=scope==='cross',rating=require('./cross-pvp-rating.cjs');
 const make=()=>social.players().filter(filter).map(role=>({role,stats:cross?rating.state(role):localStats(role)}));
 const rows=cross?store.withGlobal(make):make();
 rows.sort((a,b)=>(cross?b.stats.score-a.stats.score:b.stats.wins-a.stats.wins)||a.role.roleID-b.role.roleID);
 return rows.map(({role:r,stats},i)=>({RoleID:r.roleID,UniqueRoleId:r.roleID,RoleName:cross?require('./realms.cjs').roleLabel(r):r.baseValueAy[1],...require('./realms.cjs').roleInfo(r),RoleBangPai:r.baseValueAy[23],RoleScore:cross?stats.score:stats.wins,OrderId:i,ExploitData:JSON.stringify({TotalWinCount:stats.wins,TotalCount:stats.wins+stats.losses+stats.draws,PersistWinCount:stats.streak})}));
}
function subtitle(action,p={},scope='local'){
 if(!['local','cross'].includes(scope))return {eRet:0,proto:'subtitle_error',message:'录像来源无效'};
 require('./cross-pvp-settlement.cjs').recover();
 const replay=require('./pvp-records.cjs').subtitle(action,p,scope);if(replay)return replay;
 const r=store.get();
 if(/^see_world_/.test(action)&&scope!=='cross'||['see_high_rank','see_low_rank'].includes(action)&&scope!=='local')return {eRet:0,proto:'subtitle_error',message:'排行来源与玩法不匹配'};
 switch(action){
 case 'see_world_rank':{
  const rating=require('./cross-pvp-rating.cjs'),page=Number(typeof p==='number'||typeof p==='string'?p:p.fight_part_page??rating.tier(rating.state(r).score).id);
  if(!Number.isInteger(page)||!require('./config/battle-config.json').tables.fight_part[page])return {eRet:0,proto:'subtitle_error',message:'段位页码无效'};
  const rows=fightRows('cross',role=>rating.tier(rating.state(role).score).id===page),self=rows.find(row=>row.RoleID===r.roleID)||null;
  return {proto:'show_world_rank',dataTop10:rows.slice(0,10),dataBigger10:rows.slice(10,100),self,fight_part_page:page};
 }
 case 'see_high_rank':case 'see_low_rank':{
  const high=role=>require('./progression.cjs').cycle(role)[0]>0||highestSkillLevel(role)>=300;
  const rows=fightRows('local',role=>high(role)===(action==='see_high_rank'));
  return {proto:action==='see_high_rank'?'show_high_rank':'show_low_rank',data:rows.slice(0,10),self:rows.find(row=>row.RoleID===r.roleID)||null};
 }
 case 'see_world_offline_match_battle_record':return {proto:'show_world_offline_match_battle_record',show_world_offline_match_battle_record_list:require('./pvp-records.cjs').crossOffline(r.roleID)};
 case 'new':case 'hot':return {proto:action==='new'?'subtitle_new':'subtitle_hot',data:[]};
 case 'see_boss_damage_rank':return {proto:'show_boss_damage_rank',dataTop10:[],self:null};
 default:return {eRet:0,message:'此录像操作尚无可用的对战记录',proto:action};
 }
}
function rpc(method,p){
 const r=store.get();
 switch(method){
 case 'towerRank':return {eRet:1,rankArr:ordered(r=>r.tower?.floor||0).map(r=>[r.roleID,r.baseValueAy[1],r.baseValueAy[23],r.tower?.floor||0])};
 case 'getInnRank':return {eRet:1,innRankList:ordered(r=>r.inn?.hot||0,r=>!!r.inn).map(r=>[r.baseValueAy[1],r.inn?.level||0,r.inn?.hot||0])};
 case 'GetSchoolRankList':{
  const all=ordered(r=>r.baseValueAy[18],r=>r.baseValueAy[23]===Number(p.school));
  return {eRet:1,school:Number(p.school),maxLength:Math.max(10,all.length),isExistSL:0,isSchoolNotice:0,rankList:all.map((r,i)=>({roleID:r.roleID,userName:r.baseValueAy[1],school:r.baseValueAy[23],rankNum:i+1,goodCount:r.schoolGoodCount||0,level:r.schoolLevel||0}))};
 }
 case 'boosRankList':{
  const all=ordered(r=>r.worldBossDamage||0),sum=all.reduce((n,r)=>n+(r.worldBossDamage||0),0);
  const rows=all.map((r,i)=>({roleId:r.roleID,roleName:r.baseValueAy[1],school:r.baseValueAy[23],damage:sum?Number((100*(r.worldBossDamage||0)/sum).toFixed(2)):0,rankNum:i+1}));
  return {eRet:1,rankList:rows.slice(0,10),myRank:rows.find(x=>x.roleId===r.roleID),schoolList:[]};
 }
 case 'getGoodAndEvilRankData':{
  const all=ordered(r=>r.goodAndEvilData?.prestige||0,r=>r.goodAndEvilData?.type===Number(p.type));
  return {eRet:1,type:Number(p.type),endTime:0,myRank:all.findIndex(o=>o.roleID===r.roleID)+1,myScore:r.goodAndEvilData?.prestige||0,myMissRate:0,rankData:all.map((r,i)=>({roleInfo:require('./rogue/records.cjs').row(r),score:r.goodAndEvilData?.prestige||0,rank:i+1,missRate:0}))};
 }
 default:return null;
 }
}
module.exports={rpc,subtitle,localStats};
