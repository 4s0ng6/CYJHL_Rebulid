const B=require('./config/battle-config.json').tables,store=require('./store.cjs'),crypto=require('crypto');
const boxes=Object.values(B.insbox),gears=Object.values(B.gear);
const random=(max)=>crypto.randomInt(max);
function boxData(t){
 if(t.copyType!==5)return {};
 if(!t.exploreBoxes){t.exploreBoxes={};for(const row of boxes)refresh(t,row);}
 return t.exploreBoxes;
}
function statueData(t){
 if(t.copyType!==5)return {};
 if(!t.statueInfo){const rows=Object.values(B.statuegear).filter(row=>row.random_group===1),row=rows[random(rows.length)];t.statueInfo=Object.fromEntries(row.npcid.split('|').map(s=>s.split(',').map(Number)));}
 return t.statueInfo;
}
function statueSolved(t,gear){
 // StatueModel.setData uses row 1 as the target, regardless of starting order.
 return gear.parameter.every(id=>t.gears.includes(id))&&B.statuegear[1].npcid.split('|').every(entry=>{
  const [position,npc]=entry.split(',').map(Number);
  return t.statueInfo?.[position]===npc;
 });
}
function refresh(t,row){
 const count=row.num[0]+random(row.num[1]-row.num[0]+1),slots=Array.from({length:row.locate},(_,i)=>i+1);
 for(let i=slots.length-1;i>0;i--){const j=random(i+1);[slots[i],slots[j]]=[slots[j],slots[i]];}
 t.exploreBoxes[row.map]={dropInfo:Object.fromEntries(slots.slice(0,count).map(slot=>[slot,random(9)]))};
}
function enter(t,c,map,oldMap,broadcast){
 if(!t?.entered||t.copyType!==5)return;
 boxData(t);const cfg=boxes.find(row=>row.map===map);
 // reset=[1,1] marks renewable search areas; don't refresh while a teammate stays there.
 if(cfg&&cfg.reset[1]&&map!==oldMap&&!t.occupiedMaps?.has(map))refresh(t,cfg);
 // Send the state before EnterMapNotify. The refresh notification is for an
 // already-loaded map; sending it during a transition calls showBoxs on the old scene.
 if(cfg)c.send('TeamInfo',require('./teams.cjs').info(t));
}
function openGear(t,c,gear,broadcast){
 if(gear.type!==13)return null;
 if(t.gears.includes(gear.id))return true;
 const [item,num,npc,chance]=gear.parameter;
 if(!t.entered||t.copyType!==5||c.scene!==gear.map)return false;
 if(t.pendingVines?.[npc]===gear.id){
  c.send('OpenGearNotify',{gearId:gear.id,roleId:c.roleID,npcId:npc});
  return 'encounter';
 }
 const r=store.withRole(c.roleID,()=>store.get());
 if(!Number.isSafeInteger(r.itemObj[item])||r.itemObj[item]<num)return false;
 store.withRole(c.roleID,()=>store.update(r=>r.itemObj[item]-=num));
 c.send('ItemConsumeNotify',{ItemInfoList:[{ItemId:item,ItemCount:num}]});
 // The original packet's npcId opens the encounter before marking the vine burnt.
 if(random(100)<chance&&!t.killed.includes(npc)){
  t.pendingVines||={};t.pendingVines[npc]=gear.id;
  broadcast(t,'OpenGearNotify',{gearId:gear.id,roleId:c.roleID,npcId:npc});return 'encounter';
 }
 return true;
}
function finish(t,npc,broadcast){
 const linked=gears.filter(g=>[4,5,9].includes(g.type)&&g.parameter.includes(npc));
 if(t.pendingVines?.[npc])linked.push(B.gear[t.pendingVines[npc]]);
 for(const gear of linked)if(!t.gears.includes(gear.id)){t.gears.push(gear.id);broadcast(t,'OpenGearNotify',{gearId:gear.id,roleId:0});}
 if(t.pendingVines)delete t.pendingVines[npc];
}
function handle(c,name,p,t,broadcast){
 if(name==='StatueChangeReq'){
  const a=Number(p.changeId1),b=Number(p.changeId2),valid=t?.entered&&t.copyType===5&&c.scene===40070&&t.killed.includes(16774)&&Number.isInteger(a)&&Number.isInteger(b)&&[1,5].includes(Math.abs(a-b))&&a>=1&&b<=6&&b>=1&&a<=6;
  if(!valid){c.send('StatueChangeRes',{error:10508});return true;}
  const data=statueData(t);[data[a],data[b]]=[data[b],data[a]];
  c.send('StatueChangeRes',{error:0});broadcast(t,'StatueChangeNotify',{changeId1:a,changeId2:b});return true;
 }
 if(name!=='ExploreBoxOpenReq')return false;
 const cfg=boxes.find(row=>row.map===Number(p.map)),slot=Number(p.locate);
 const drops=t&&boxData(t)[p.map]?.dropInfo;
 if(!t?.entered||t.copyType!==5||c.scene!==Number(p.map)||!cfg||!Object.hasOwn(drops||{},slot)){c.send('ExploreBoxOpenRes',{error:10016});return true;}
 const pool=cfg.drop.split('|').map(s=>s.split(',').map(Number));let cursor=random(pool.reduce((sum,row)=>sum+row[2],0));
 const [item,num]=pool.find(row=>(cursor-=row[2])<0);
 store.withRole(c.roleID,()=>store.update(r=>r.itemObj[item]=(r.itemObj[item]||0)+num));
 delete drops[slot];c.send('ExploreBoxOpenRes',{error:0});
 broadcast(t,'ExploreBoxOpenNotify',{map:Number(p.map),locate:slot,roleId:c.roleID,itemId:item,itemCount:num});
 return true;
}
module.exports={boxData,statueData,statueSolved,enter,openGear,finish,handle};
