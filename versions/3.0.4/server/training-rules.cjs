// SkillUpgradeModel.getTrainingCoe/getGengu/getUpgrdSpeed and
// NonBattleBuffModel.speedBonus, evaluated from a role's own snapshot.
const B = require('./effective-config.cjs').tables;
const C = require('./config/constants.json');
function coefficient(role, entity = require('./battle-runtime.cjs').player(role)) {
  return Math.max(.1, 1 - (Math.min(200, entity.perception.getRawValue()) +
    10 * entity.skillUpgCostRd.finalValue) / C[16]);
}
function skillCoefficient(role, id) {
  const B = require('./grasp-policy.cjs').tables();
  const quality = role.skillGrasp?.skillGrasp?.[id]?.rare;
  return B.skill_quality[id]?.[quality]?.Coefficient ?? B.skill[id].Coefficient;
}
function storedHanyusui(role, now = Date.now()) {
  const value = Number(role.hanyusuiTime) || 0;
  // Releases before this repair wrote an epoch-millisecond deadline.
  return Math.max(0, value > 1e10 ? (value - now) / 1000 : value);
}
function migrate(role) {
  if (!(role.hanyusuiTime > 1e10)) return false;
  role.hanyusuiTime = storedHanyusui(role,role.training?.beginTime ?? Date.now());
  return true;
}
function periods(buffs, name) {
  return buffs[name+'Periods'] || [[0,Number(buffs[name+'Time'])||0]];
}
function buffRemaining(buffs, name, seconds) {
  return periods(buffs,name).reduce((sum,[from,to])=>sum+Math.max(0,to-Math.max(from,seconds)),0);
}
function buffsAtStart(role, now = Date.now()) {
  return role.training?.buffs || {hanyusuiTime:storedHanyusui(role,role.training?.beginTime ?? now),
    genguTime:Number(role.gengudanTime ?? role.genguTime)||0};
}
function activeSeconds(role, now = Date.now(), speed) {
  const t = role.training;
  if (!t) return 0;
  const rate = speed ?? t.hungerSpeed ?? .03;
  return Math.max(0, Math.min(28800, (now - t.beginTime) / 1000,
    Math.min(role.baseValueAy[31], t.hg ?? role.baseValueAy[31]) / Math.max(.001, rate)));
}
function remaining(role, now = Date.now()) {
  const t = role.training, active = [1,2].includes(t?.operate) ? activeSeconds(role, now) : 0;
  const buffs=buffsAtStart(role,now),genguTime=buffRemaining(buffs,'gengu',active);
  return {
    hanyusuiTime: buffRemaining(buffs,'hanyusui',active),
    genguTime, genGuDan:genguTime,
    localTrainingState:clientState(role,now),
  };
}
function addBuff(role, name, field, seconds, now) {
  if(!Number.isSafeInteger(seconds)||seconds<=0)throw Error('修炼药效时长无效');
  const t=role.training,training=[1,2].includes(t?.operate);
  const value=remaining(role,now)[name+'Time']+seconds;
  if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER)throw Error('修炼药效时长超过可保存范围');
  if(training){
    t.buffs ||= buffsAtStart(role,now);
    const spans=t.buffs[name+'Periods'] ||= periods(t.buffs,name).filter(([from,to])=>to>from);
    const at=activeSeconds(role,now),last=spans.at(-1);
    if(last&&last[1]>=at)last[1]+=seconds;
    else spans.push([at,at+seconds]);
  }
  role[field]=value;
  return value;
}
function addHanyusui(role, seconds, now = Date.now()) {return addBuff(role,'hanyusui','hanyusuiTime',seconds,now);}
function addGengu(role, seconds, now = Date.now()) {return addBuff(role,'gengu','gengudanTime',seconds,now);}
function profile(role, flag, now = Date.now(), entity = require('./battle-runtime.cjs').player(role)) {
  const b = role.baseValueAy, cycle = role.marryObj?.cycleObj || [];
  const blood = cycle[8] || [0,0,0,0], random = cycle[4] || [0,0,0,0], foster = cycle[7] || [0,0,0,0];
  const inner = Math.floor(.1 * (role.skillMap[8]?.[0] || 0));
  const normalGengu = b[9] + blood[2] + foster[2] + inner;
  const drugGengu = b.slice(7,11).reduce((a,v)=>a+v,0) - 30 + inner +
    blood.reduce((sum,v,i)=>sum+v-random[i],0) + foster[2] + random[2];
  const fusion = require('./inner-fusion.cjs').battleProjection(role);
  const sourceLevel = role.skillMap[1113]?.[0] || (fusion && role.skillMap[fusion.skillId]?.[0]) || 0;
  const skill = !fusion || fusion.traitIds.includes('1113:1') ? sourceLevel : 0, buff = B.buff[1062];
  const skillBonus = skill > 0 ? buff.SkillLevel === 1 ?
    B.skill_level[skill === 999 ? 999 : 10 * Math.floor(skill / 10)][1062] : buff.DataN[0] : 0;
  const vein = role.veinObj?.[1]?.[4005] || 0;
  return {
    normalGengu, drugGengu,
    bonus: skillBonus + (vein > 0 ? B.acupoint[4005].effect[vein] : 0) +
      (Number(flag) === 1 ? B.bedlevel[role.marryObj?.bedLevel]?.capacity || 0 : 0),
    vipSeconds: require('./training-vip.cjs').secondsRemaining(role,now),
    costCoefficient: coefficient(role, entity),
  };
}
function segments(profile, buffs, seconds, operate = 1) {
  const hy=periods(buffs,'hanyusui'),gg=periods(buffs,'gengu');
  const cuts = [...new Set([0, seconds, ...hy.flat(), ...gg.flat(), profile.vipSeconds]
    .filter(t => t >= 0 && t <= seconds))].sort((a,b)=>a-b);
  const result=[];
  for (let i=1;i<cuts.length;i++) {
    const from = cuts[i-1], gengu = gg.some(([start,end])=>from>=start&&from<end) ? profile.drugGengu : profile.normalGengu;
    const bonus = profile.bonus + (hy.some(([start,end])=>from>=start&&from<end) ? B.buff[1043].DataN[0] : 0) +
      (from < profile.vipSeconds ? C[200] : 0);
    result.push([from,cuts[i],C[operate===2?31:12]*(1+gengu/C[13])*(1+.01*bonus)]);
  }
  return result;
}
function progress(profile,buffs,seconds,operate=1) {
  return segments(profile,buffs,seconds,operate).reduce((sum,[from,to,rate])=>sum+(to-from)*rate,0);
}
// MP recovery shares TrainingMpModel.getTrainingSpeed with meditation.
// Stop charging timed bonuses the moment the displayed bar reaches its cap.
function recover(profile,buffs,seconds,gap) {
  if (!Number.isFinite(seconds) || seconds<0 || !Number.isFinite(gap) || gap<=0) return null;
  let progress=0;
  for (const [from,to,rate] of segments(profile,buffs,seconds,2)) {
    if (!Number.isFinite(rate) || rate<=0) return null;
    if (progress+(to-from)*rate>=gap) return {gain:gap,seconds:from+(gap-progress)/rate};
    progress+=(to-from)*rate;
  }
  return {gain:Math.floor(progress),seconds};
}
function clientState(role,now=Date.now()) {
  const t=role.training;if(![1,2].includes(t?.operate))return null;
  const maxSeconds=activeSeconds(role,t.beginTime+28800000),buffs=buffsAtStart(role,now);
  return {version:1,operate:t.operate,beginTime:t.beginTime,serverTime:now,maxSeconds,
    segments:segments(t.profile||profile(role,t.flag,t.beginTime),buffs,maxSeconds,t.operate),
    genguPeriods:periods(buffs,'gengu'),hanyusuiPeriods:periods(buffs,'hanyusui')};
}
function consume(role, buffs, seconds) {
  role.hanyusuiTime = buffRemaining(buffs,'hanyusui',seconds);
  role.gengudanTime = buffRemaining(buffs,'gengu',seconds);
  return {hanyusuiTime:role.hanyusuiTime,genguTime:role.gengudanTime};
}
module.exports = {coefficient,skillCoefficient,storedHanyusui,migrate,activeSeconds,buffsAtStart,remaining,addHanyusui,addGengu,profile,progress,recover,consume,clientState};
