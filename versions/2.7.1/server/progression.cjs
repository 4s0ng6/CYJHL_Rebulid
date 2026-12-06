const store=require('./store.cjs'),crypto=require('node:crypto'),C=require('./config/constants.json'),B=require('./config/battle-config.json').tables;
const indices={cultivation:7,blood:8,random:4};
const sum=a=>a.reduce((v,n)=>v+n,0);
function points(value){if(!Array.isArray(value)||value.length!==4||value.some(n=>!Number.isInteger(n)||n<0||n>1000000000))throw Error('培养属性须为四个 0 至 1000000000 的整数');return [...value];}
function savedName(value){return typeof value==='string'&&value.trim()&&!['undefined','null'].includes(value.trim())?value.trim():null;}
function cycle(role){const raw=role.marryObj?.cycleObj||[],v=[...raw];v[0]=Number.isInteger(v[0])&&v[0]>=0?v[0]:0;v[1]=Array.isArray(v[1])?v[1]:[];
 // PropertyUI reads cycleData[2][0]. Legacy local saves used the scalar 0.
 v[2]=Array.isArray(v[2])?[...v[2]]:[];v[2][0]=savedName(v[2][0])||savedName(role.baseValueAy?.[1])||'无名侠客';
 for(const i of [4,7,8])v[i]=Array.isArray(v[i])&&v[i].length===4?v[i].map(n=>Math.max(0,Number(n)||0)):[0,0,0,0];return v;}
// RoleOtherInfo.getWuReduce adds [natural wisdom, blood wisdom] and only then
// the current foster wisdom and reading levels. Never put foster points here.
function currentWisdom(role){return [Math.max(0,Number(role.baseValueAy?.[10])||0),cycle(role)[8][3]];}
function validWisdom(value){return Array.isArray(value)&&value.length===2&&value.every(n=>Number.isFinite(n)&&n>=0);}
function maxWisdom(role){
  const current=currentWisdom(role),saved=validWisdom(role.marryObj?.maxWuxin)?[...role.marryObj.maxWuxin]:current;
  // These zero sentinels are explicitly replaced by the native getter.
  if(saved[0]===0)saved[0]=current[0];
  if(saved[1]===0&&current[1]>0)saved[1]=current[1];
  return saved;
}
function updateMaxWisdom(role,{refresh=false}={}){
  const saved=maxWisdom(role),current=currentWisdom(role);
  // Text 3446 mentions historical maximum wisdom, but no supplied resource
  // defines separate component maxima. Conservatively retain an observed pair;
  // never combine components from different times into an unobserved peak.
  const next=refresh&&sum(current)>sum(saved)?current:saved;
  role.marryObj||={};role.marryObj.maxWuxin=next;return [...next];
}
function view(role){const c=cycle(role);return {rounds:c[0],firstLifeName:c[2][0],cultivation:[...c[7]],blood:c[8].map((n,i)=>Math.max(0,n-c[4][i])),random:[...c[4]]};}
function validate(data){if(!data||typeof data!=='object'||Array.isArray(data))throw Error('培养数据无效');for(const key of Object.keys(data)){if(key==='rounds'){if(!Number.isInteger(data[key])||data[key]<0||data[key]>10000)throw Error('轮次须为 0 至 10000 的整数');}else if(key==='firstLifeName'){if(!savedName(data[key])||data[key].trim().length>16)throw Error('第一世名字须为1至16字');}else if(Object.hasOwn(indices,key))points(data[key]);else throw Error('未知培养属性');}}
function edit(role,data){validate(data);const old=view(role),c=cycle(role);for(const [key,value]of Object.entries(data))old[key]=value;c[0]=old.rounds;c[2][0]=old.firstLifeName.trim();c[7]=old.cultivation;c[4]=old.random;c[8]=old.blood.map((n,i)=>n+old.random[i]);role.marryObj||={};role.marryObj.cycleObj=c;require('../client/rules/cycle-data.js').migrate(role);updateMaxWisdom(role,{refresh:Object.hasOwn(data,'blood')||Object.hasOwn(data,'random')});return c;}
function rpc(method,p={}){
 if(!['WashMedicine','washAdditionalArr','ChangeBlood','AddChangeBlood'].includes(method))return null;
 const r=store.get(),c=cycle(r),v=view(r);
 if(method==='WashMedicine'){
  const type=Number(p.washType??0);if(![0,1,2].includes(type))return {eRet:0,message:'洗髓类型无效'};
  let values;try{values=points(type===0?[p.armStrong,p.shenFa,p.bone,p.understanding].map(n=>Number(n)+10):type===1?p.addArr:p.fosterArr);}catch(e){return {eRet:0,message:e.message};}
  const budget=type===0?sum(r.baseValueAy.slice(37,41)):sum(type===1?v.blood:v.cultivation);
  if(sum(values)!==budget||type===0&&values.some(n=>n<10))return {eRet:0,message:'分配点数须与现有属性点总数一致'};
  const cost=type===0?Math.min(1000,100*2**Math.min(4,r.washTimes||0)):Number(C[type===1?91:257]);
  if(r.curGold<cost)return {eRet:2};
  const updated=store.update(role=>{role.curGold-=cost;if(type===0){for(let i=0;i<4;i++)role.baseValueAy[7+i]=role.baseValueAy[37+i]=values[i];role.washTimes=(role.washTimes||0)+1;updateMaxWisdom(role,{refresh:true});}else edit(role,{[type===1?'blood':'cultivation']:values});});
  const cy=cycle(updated);return {eRet:1,armStrong:updated.baseValueAy[37],shenFa:updated.baseValueAy[38],bone:updated.baseValueAy[39],understanding:updated.baseValueAy[40],bloodArr:cy[8],fosterArr:cy[7],maxWuxin:maxWisdom(updated),curGold:updated.curGold,washTimes:updated.washTimes||0};
 }
 if(method==='washAdditionalArr'){
  const total=sum(v.random);if(!total)return {eRet:7};if(r.curGold<50)return {eRet:3};
  if(p.attrID!==undefined&&(!Number.isInteger(p.attrID)||p.attrID<1||p.attrID>4))return {eRet:0,message:'属性选择无效'};
  const fresh=[0,0,0,0];
  if(p.attrID)fresh[p.attrID-1]=total;
  else if(total<=10000){for(let i=0;i<total;i++)fresh[crypto.randomInt(4)]++;}
  else {const weights=Array.from({length:4},()=>crypto.randomInt(1,1000000)),weight=sum(weights);for(let i=0;i<4;i++)fresh[i]=Math.floor(total*weights[i]/weight);fresh[crypto.randomInt(4)]+=total-sum(fresh);}
  const updated=store.update(role=>{role.curGold-=50;edit(role,{random:fresh});});const cy=cycle(updated);
  return {eRet:1,attArr:fresh,bloodArr:cy[8],maxWuxin:updated.marryObj.maxWuxin,curGold:updated.curGold};
 }
 const config=B.blood[p.cID];if(!config)return {eRet:0};const natural=r.baseValueAy.slice(37,41);if(sum(natural)>=90)return {eRet:2};
 const cost=method==='ChangeBlood'?config.price:config.price2;if(r.curGold<cost)return {eRet:3};const [index,increment]=config.date,gain=Math.min(increment,90-sum(natural));
 const changed=store.update(role=>{role.curGold-=cost;role.baseValueAy[6+index]+=gain;role.baseValueAy[36+index]+=gain;updateMaxWisdom(role,{refresh:true});});
 return {eRet:1,curGold:changed.curGold,baseValueAy:changed.baseValueAy,maxWuxin:maxWisdom(changed),armStrong:changed.baseValueAy[37],shenFa:changed.baseValueAy[38],bone:changed.baseValueAy[39],understanding:changed.baseValueAy[40]};
}
module.exports={cycle,view,validate,edit,maxWisdom,updateMaxWisdom,rpc};
