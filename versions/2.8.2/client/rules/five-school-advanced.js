(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else (globalThis.LocalGame||={}).installFiveSchoolAdvanced=factory;
})(function install(req,data){
  'use strict';
  const cf=req('CFMgr'),H=cf.localFiveSchoolCombat;
  if(!H)throw Error('七门领悟战斗桥接尚未安装');
  if(H.advancedInstalled)return H;
  H.advancedInstalled=true;
  const forms=[1146,1147,1148,1748],liuji=[1087,1130,1931],jiutian=[1099,...forms];
  const buff=data.buffIDs;
  const bag=actor=>H.state(actor).advanced;
  const grade=(actor,key)=>cf.dic.localFinalGraspVersion&&data.group(key)?.schoolID===1099?0:H.grade(actor,key);
  H.canUseAtActionStart=function(actor,id){
    if(actor.isMpAvailable(id))return true;
    const s=H.getState(actor,buff.guiyuan),saved=s?.localRecovery;
    if(!grade(actor,'guiyuan')||!saved||saved.left<=0||H.state(actor).action&&!H.state(actor).action.ended||
       actor.hasEffectType(238)||actor.isDead||actor.consumeMpSate)return false;
    const skill=actor.getSkill(id);if(!skill||[6,7].includes(skill.get('Type1')))return false;
    // Read-only preview for simultaneous group input. The actual native tick
    // remains at this actor's initiative position, after earlier enemies act.
    const base=Math.floor(actor.mp.finalValue*saved.percent/100*saved.multiplier);
    const healed=Math.floor(base*(1-.01*Math.min(100,actor.mpHealResist.finalValue))/(1+actor.getCurAutoValue()));
    return Math.min(actor.mp.finalValue,actor.mp.remaining+healed)>=skill.mpCost;
  };
  function params(actor,key){const q=grade(actor,key);return q?H.parameters(key,q,data.group(key).params[q-1]):null;}
  function ownCast(c,ids){return !!c?.active&&ids.includes(c.skillID);}
  function hit(h){return !h.dodged&&!h.parry&&!h.specialparry&&!h.contestFailed&&!h.transfer&&!h.resolved;}
  function mainHits(c,hits){return hits.filter(h=>Number(h.localFiveTarget??h.target)===Number(c.primary.battleID));}
  function applyYanghen(c){
    if(!c.advanced?.completed)return;
    if(H.additions()){
      const p=params(c.actor,'yanghen');if(!p)return;
      c.advanced.yanghenDone||=new Map();
      const targets=new Set(c.hits.filter(hit).map(h=>c.actor.battleSystem.getPlayer(String(h.localFiveTarget??h.target))).filter(Boolean));
      for(const target of targets){
        // Native pending stun results can settle after runTurn returns. Add
        // only the newly established request; never duplicate the base layer.
        const requested=1+(c.advanced.failedStun?.has(target)?1:0),done=c.advanced.yanghenDone.get(target)||0;
        if(requested<=done)continue;c.advanced.yanghenDone.set(target,requested);
        const old=H.getState(target,buff.yanghen),entry={grade:grade(c.actor,'yanghen'),level:c.actor.getSkillLv(1087),caster:c.actor};
        const added=Array.from({length:requested-done},()=>({...entry}));
        const layers=[...(old?.localYangLayers||[]),...added].sort((a,b)=>b.grade-a.grade||b.level-a.level).slice(0,2);
        const sum=layers.reduce((v,x)=>v+H.parameters('yanghen',x.grade,{}).vulnerability,0);
        const s=H.addState(target,buff.yanghen,{caster:layers[0].caster,skillID:1931,turns:3,stacks:layers.length,dataN:[-sum/layers.length],power:sum,stronger:false});
        if(s)s.localYangLayers=layers;
      }
      return;
    }
    for(const target of c.advanced.failedStun||[]){
      if(!c.hits.some(h=>Number(h.localFiveTarget??h.target)===Number(target.battleID)&&hit(h)))continue;
      c.advanced.failedStun.delete(target);
      const p=params(c.actor,'yanghen');if(p)H.addState(target,buff.yanghen,{caster:c.actor,skillID:1931,turns:3,dataN:[-p.vulnerability],power:p.vulnerability});
    }
  }
  function heart(actor,fill=false){
    if(!grade(actor,'jianxin'))return;
    const old=H.getState(actor,buff.jianxin),n=old?.numOverlap||0;
    H.addState(actor,buff.jianxin,{turns:H.additions()?4:3,stacks:fill?2:Math.min(2,n+1),skillID:1099,power:grade(actor,'jianxin')});
  }
  function recoveryRate(q,level){
    const table=cf.getTable('skill_level'),keys=Object.keys(table).map(Number).filter(n=>n<=Math.min(999,level));
    const row=table[Math.max(0,...keys)],value=Number(row?.[2162+q]);
    if(!Number.isFinite(value))throw Error('六极归元缺少原等级曲线');
    return Math.round(value*4/3*1e6)/1e6;
  }
  function penetrate(actor,target,turns,skillID=1099){
    const old=H.getState(target,2010);
    if(old&&cf.dic.localNativeSchoolVersion){
      // Refresh the existing native suppression ledger in place. Replacing it
      // would restore, remove and possibly trigger the same shield again.
      const probe=req('StatusEffectFactory').createStatusEffect(2010,actor,target,skillID);
      const rejected=target.immuneSE(probe,{});probe.disposeSideEffects();if(rejected)return null;
      const remaining=old.permanent?Infinity:old.localFive?old.roundLeft:Math.max(0,old.numRounds-old.round);
      if(!Number.isFinite(remaining))return old;
      return H.retimeState(target,old,Math.max(turns,remaining));
    }
    // Keep a longer native penetration. Our clock otherwise includes target
    // actions skipped by control, and restoration stays with native Effect110.
    if(old&&!old.localFive&&(old.permanent||Math.max(0,old.numRounds-old.round)>=turns))return old;
    const expiry=old?.localFiveExpires;
    const s=H.addState(target,2010,{caster:actor,skillID,turns});
    if(s&&Number.isFinite(expiry))s.localFiveExpires=Math.max(expiry,s.localFiveExpires);
    return s;
  }
  H.wrap(req('DataSkill').prototype,'get',function(original,args){
    if(args[0]==='Cost'&&Number(this.id)===1087){const p=params(this.owner,'zhouliu');if(p)return p.mpCost;}
    if(H.additions()&&args[0]==='Cost'&&forms.includes(Number(this.id))){
      const a=this.owner,p=params(a,'jianxin'),c=H.current(a);
      if(p&&(!c||c.active)&&((H.getState(a,buff.jianxin)?.numOverlap||0)>=2||c?.advanced?.heart))return original.apply(this,args)*(1-p.costReduction/100);
    }
    return original.apply(this,args);
  });
  H.penetrate=penetrate;
  H.wrap(req('BattleEntity').prototype,'statusTakeEffect',function(original,args){const previous=bag(this).settingCD;bag(this).settingCD=new Set(this._skillCD2Add||[]);try{return original.apply(this,args);}finally{bag(this).settingCD=previous;}});
  H.wrap(req('BattleEntity').prototype,'addToCDByAmount',function(original,args){const action=H.state(this).action,c=action?.casts.find(c=>c.skillID===Number(args[0])&&c.advanced?.heart&&!c.advanced.cdApplied);if(c&&bag(this).settingCD?.has(Number(args[0]))){args[1]=Math.max(1,args[1]-(H.additions()?2:1));c.advanced.cdApplied=true;}return original.apply(this,args);});
  H.subscribe({
    battleStart(e){heart(e.actor,H.additions());},
    cleanup(e){
      const b=bag(e.actor),ending=e.reason==='battle'||e.reason==='death'||e.actor.isDead;
      for(const key of ['guiyuan','jianxin']){if(key==='jianxin'&&cf.dic.localFinalGraspVersion)continue;const s=H.getState(e.actor,buff[key]);if(s&&(ending||!grade(e.actor,key)||s.localFivePower!==grade(e.actor,key)))H.removeState(e.actor,s.id,'qualification');}
      if(ending||!grade(e.actor,'guanmai')||b.guanmaiGrade!==grade(e.actor,'guanmai')){delete b.guanmai;delete b.guanmaiGrade;}
      if(ending||!grade(e.actor,'jianxin'))delete b.pendingHeart;
    },
    actionStart(e){
      const burn=H.additions()&&H.getState(e.actor,buff.yanghen);
      if(burn?.localYangLayers&&burn.localFiveCreationAction!==e.action.id)for(const layer of burn.localYangLayers){
        const p=H.parameters('yanghen',layer.grade,{}),L=layer.level,M=e.actor.mp.limit,A=layer.caster.fdmgBonus.finalValue;
        const amount=Math.floor(Math.max(0,p.burnScalePercent/100*((140+.04*L)*(1+.01*L)-M/30)*(1+A/100)));
        if(amount>0&&!e.actor.isDead){
          const damage=()=>layer.caster.dealDamage(amount,e.actor,0);
          if(H.overlordBlade?.withTrueDamage)H.overlordBlade.withTrueDamage(layer.caster,e.actor,damage);
          else damage();
          e.actor.battleSystem.addDotInfo({target:e.actor,dmg:-amount});
        }
      }
      const s=H.getState(e.actor,buff.guiyuan),saved=s?.localRecovery;if(!saved||saved.left<=0)return;e.actor.recoverMp(Math.floor(e.actor.mp.finalValue*saved.percent/100*saved.multiplier));saved.left--;
    },
    actionEnd(e){const s=H.getState(e.actor,buff.guiyuan);if(s?.localRecovery?.left===0)H.removeState(e.actor,buff.guiyuan,'expired');},
    castStart(e){const c=e.cast,b=bag(e.actor);c.advanced={};
      if(ownCast(c,[1130])&&grade(e.actor,'guanmai')&&(b.guanmai||0)>=3){c.advanced.guanmai=params(e.actor,'guanmai').damage/100;b.guanmai=0;}
      if(!ownCast(c,forms))return;
      const s=H.getState(e.actor,buff.jianxin),pHeart=params(e.actor,'jianxin');
      if(pHeart&&(s?.numOverlap||0)>=2){c.advanced.heart=pHeart.damage/100;H.removeState(e.actor,buff.jianxin);}
      const p=params(e.actor,'guanzhao');
      if(p&&(H.additions()||H.state(e.actor).turn>=(b.cooldownUntil||0))){if(!H.additions())b.cooldownUntil=H.state(e.actor).turn+4;c.advanced.guanzhao=p;penetrate(e.actor,c.primary,H.additions()?3:2);}
    },
    beforeAttack(e){const c=e.cast;if(ownCast(c,[1087])&&grade(e.actor,'guanmai')&&e.skill.useMp&&e.feat.get('Special')===8&&e.actor.mp.remaining>=e.dSkill.mpCost)c.advanced.enhanced=true;},
    stateResult(e){if(e.buffID===2084&&ownCast(e.cast,[1931])&&grade(e.caster,'yanghen')&&(e.immune||e.resisted)){const c=e.cast;c.advanced.failedStun||=new Set();c.advanced.failedStun.add(e.target);applyYanghen(c);}},
    castEnd(e){const c=e.cast,a=c.advanced||{},b=bag(e.actor);a.completed=true;
      if(ownCast(c,[1087])&&a.enhanced&&grade(e.actor,'guanmai')){b.guanmai=Math.min(3,(b.guanmai||0)+1);b.guanmaiGrade=grade(e.actor,'guanmai');}
      if(ownCast(c,[1931]))applyYanghen(c);
      if(ownCast(c,[1130])&&grade(e.actor,'guiyuan')){const q=grade(e.actor,'guiyuan'),ticks=e.actor.neigongSkillID===1125?3:2,s=H.addState(e.actor,buff.guiyuan,{turns:ticks,skillID:1130,power:q});if(s)s.localRecovery={left:ticks,percent:recoveryRate(q,e.actor.getSkillLv(1087)),multiplier:e.actor.qingongSkillID===1110?2:1};}
      if(ownCast(c,jiutian)){
        if(a.guanzhao&&mainHits(c,e.hits).some(hit)){
          const target=c.primary,old=H.getState(target,buff.jianxi),values=[...(old?.localLayers||[]),a.guanzhao.vulnerability].sort((x,y)=>y-x).slice(0,2),sum=values.reduce((x,y)=>x+y,0);
          // Absolute aggregate R2 contribution; native overlap must not multiply
          // the sum a second time. Expose two layers to UI after applying it.
          const s=H.addState(target,buff.jianxi,{caster:e.actor,skillID:c.skillID,turns:H.additions()?4:3,stacks:values.length,dataN:[-sum/values.length],power:sum,stronger:false});if(s)s.localLayers=values;
        }
        if(!H.additions()||c.active)heart(e.actor);
      }
      if(c.kind==='shipo'&&b.pendingHeart){b.pendingHeart=false;heart(e.actor,true);}
    },
    shipoSuccess(e){if(grade(e.defender,'jianxin'))bag(e.defender).pendingHeart=true;},
    hitRate(e){const p=liuji.includes(e.skillID)?params(e.actor,'liujiAccuracy'):jiutian.includes(e.skillID)?params(e.actor,'jiutianAccuracy'):null;if(p)e.add+=p.hit;
      if(jiutian.includes(e.skillID)){const q=e.skillID===1099||e.kind==='shipo'?params(e.actor,'jianqi'):e.kind==='active'&&forms.includes(e.skillID)?params(e.actor,'jianchu'):null;if(q)e.add+=q.hit;}
    },
    pozhao(e){const p=liuji.includes(e.skillID)?params(e.actor,'liujiAccuracy'):jiutian.includes(e.skillID)?params(e.actor,'jiutianAccuracy'):null;if(p)e.add+=p.parry;},
    qualification(e){const p=params(e.actor,'jiutianAccuracy');if(p){e.hit+=p.hit;e.parry+=p.parry;}},
    damage(e){const a=e.cast?.advanced;if(a&&e.dSkill===e.cast.dSkill&&e.kind==='active')e.add+=(a.guanmai||0)+(a.heart||0);
      if(jiutian.includes(e.skillID)){const p=e.skillID===1099||e.kind==='shipo'?params(e.actor,'jianqi'):e.kind==='active'&&forms.includes(e.skillID)?params(e.actor,'jianchu'):null;if(p)e.add+=p.damage/100;}
    },
    parry(e){if(e.cast?.advanced?.heart)e.prevent=true;},
    shipo(e){if(e.cast?.advanced?.heart)e.prevent=true;}
  });
  H.recoveryRate=recoveryRate;
  return H;
});
