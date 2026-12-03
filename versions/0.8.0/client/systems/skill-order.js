(function(factory){if(typeof module==='object')module.exports=factory;else LocalGame.installSkillOrder=factory;})(function(req){
  const cf=req('CFMgr');
  // Keep native order within ready groups. Original cooling skills sort by
  // remaining rounds in descending order.
  function order(rows){
    const byId=new Map();for(const row of rows||[]){const id=Number(row.id);if(id&&!byId.has(id))byId.set(id,{...row,id});}
    return [...byId.values()].sort((a,b)=>Number(a.rl>0)-Number(b.rl>0)||(a.rl>0&&b.rl>0?b.rl-a.rl:0)||(a.rl<=0&&b.rl<=0?Number(a.s===2)-Number(b.s===2):0));
  }
  const entity=req('BattleEntity').prototype,all=entity.getCurrentAllSkills;
  if(!entity.localUniqueSkillList){entity.localUniqueSkillList=true;entity.getCurrentAllSkills=function(){return [...new Set(all.apply(this,arguments).map(Number))];};}
  if(typeof window!=='undefined'){
    const pane=req('UltSkSelectionPane').UltSkSelectionPane.prototype,set=pane.setSkillData;
    pane.setSkillData=function(rows){return set.call(this,order(rows));};
    const start=pane.start;pane.start=function(){this.scrollView.content.removeAllChildren();this.skillData=order(this.skillData);return start.apply(this,arguments);};
  }
  return order;
});
