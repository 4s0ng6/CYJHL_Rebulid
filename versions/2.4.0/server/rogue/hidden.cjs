const B=require('../config/battle-config.json').tables;
function attach(run){
 const R=require('./state.cjs'),m=run.mapData,rule=B.rogue_hidden[1];
 if(run.isHide){m.td.hId=1;return;}
 if(run.levelId<rule.level[1]||m.f!==B.rogue_level[run.levelId].floor||R.trunk(run)?.type!==4001)return;
 if(!run.hiddenMapData){
  const md={};for(const p of Object.values(B.rogue_point).filter(p=>p.group===rule.hidden[1])){
   const pool=p.trunk.filter(id=>B.Rogue_trunk[id].levelunlock.includes(run.levelId));
   if(pool.length)(md[p.floor]||=[]).push({[p.id]:R.pick(pool)});
  }
  run.hiddenMapData={md,ps:[],td:{pId:0,zd:[],hpId:0,hId:1},f:1,fbs:m.fbs.slice(),fbz:[],mded:{},s:0,ir:0};
 }
 m.td.hId=1;run.mapData2={md:run.hiddenMapData.md,ps:run.hiddenMapData.ps};
}
function enter(run,point){
 const R=require('./state.cjs');
 if(!run.isHide){if(!run.mapData.td.hId||!run.hiddenMapData)return false;
  const candidate={...run,mapData:run.hiddenMapData};if(!R.available(candidate,point))return false;
  run.parentMapData=run.mapData;run.mapData=run.hiddenMapData;run.isHide=1;
 }
 if(!R.available(run,point))return false;
 R.enter(run,point);run.mapData.td.hId=1;
 run.mapData2={md:run.hiddenMapData.md,ps:run.hiddenMapData.ps};return true;
}
function leave(run){
 if(!run.isHide||!run.parentMapData)return false;
 run.hiddenMapData=run.mapData;run.mapData=run.parentMapData;delete run.parentMapData;
 run.mapData.td.hpId=run.hiddenMapData.td.pId;run.isHide=0;
 run.mapData.s+=run.hiddenMapData.s;run.hiddenMapData.s=0;
 run.mapData2={md:run.hiddenMapData.md,ps:run.hiddenMapData.ps};return true;
}
module.exports={attach,enter,leave};
