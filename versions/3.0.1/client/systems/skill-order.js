(function(factory){if(typeof module==='object')module.exports=factory;else LocalGame.installSkillOrder=factory;})(function(req){
  // Keep native order within ready groups. Original cooling skills sort by
  // remaining rounds in descending order.
  function order(rows){
    const byId=new Map();for(const row of rows||[]){const id=Number(row.id);if(id&&!byId.has(id))byId.set(id,{...row,id});}
    return [...byId.values()].sort((a,b)=>Number(a.rl>0)-Number(b.rl>0)||(a.rl>0&&b.rl>0?b.rl-a.rl:0)||(a.rl<=0&&b.rl<=0?Number(a.s===2)-Number(b.s===2):0));
  }
  const entity=req('BattleEntity').prototype, cf=req('CFMgr');
  if(entity.localUniqueSkillList)return order;
  entity.localUniqueSkillList=true;
  const all=entity.getCurrentAllSkills, ultimate=entity.getCurrentUltimateSkills;
  entity.getCurrentAllSkills=function(...args){
    return [...new Set(all.apply(this,args).map(Number))];
  };
  entity.getCurrentUltimateSkills=function(...args){
    const skills=new Set(ultimate.apply(this,args));
    for(const id of this.localExternalTreasureSkills||[])skills.add(id);
    for(const id of this.localAdminSkills||[])if(this.getSkillLv(id)>0)skills.add(id);
    return [...skills];
  };
  // Use the original level, then the replacement chain, then borrowed inner arts.
  for(const name of ['BattleEntity','PlayerBattleEntity']){
    const actor=req(name).prototype, level=actor.getSkillLv;
    actor.getSkillLv=function(id){
      const direct=level.call(this,id);
      if(direct)return direct;
      const seen=new Set([Number(id)]);
      let next=Number(id);
      while(next){
        next=Number(cf.getItem(next,'skill')?.Replace);
        if(!next||seen.has(next))break;
        seen.add(next);
        const value=level.call(this,next);
        if(value)return value;
      }
      return cf.localInnerFusion?.borrowedLevel(this,id)||direct;
    };
  }
  if(typeof window!=='undefined'){
    const pane=req('UltSkSelectionPane').UltSkSelectionPane.prototype,set=pane.setSkillData;
    pane.setSkillData=function(rows){return set.call(this,order(rows));};
    const start=pane.start;pane.start=function(){this.scrollView.content.removeAllChildren();this.skillData=order(this.skillData);return start.apply(this,arguments);};
  }
  return order;
});
