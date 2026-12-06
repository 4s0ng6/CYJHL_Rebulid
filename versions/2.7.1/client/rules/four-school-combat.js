(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installFourSchoolCombat=factory;})(function install(req,data){
  'use strict';
  const cf=req('CFMgr'),H=cf.localFiveSchoolCombat;
  if(!H)throw Error('四门领悟缺少战斗桥接');if(H.fourSchool)return H;
  const DS=req('DataSkill').prototype,Skill=req('Skill').prototype,Entity=req('BattleEntity').prototype,SF=req('StatusEffectFactory'),Raw=req('RawBonus'),Final=req('FinalBonus');
  const enabled=()=>cf.dic.localFourSchoolVersion===data.VERSION;
  const values=(key,q)=>H.parameters(key,q,data.params(key,q,cf.dic.localNativeSchoolVersion));
  const family=(a,id)=>data.families[a?.attackSkillEquipped]?.includes(Number(id));
  const active=c=>c?.active&&c.action?.kind==='active';
  const valid=h=>!h.dodged&&!h.parry&&!h.specialparry&&!h.contestFailed&&!h.transfer&&!h.resolved;
  function param(a,key){const g=data.group(key);if(!enabled()||!a||!g||cf.dic.localFinalGraspVersion&&g.schoolID!==1983||a.attackSkillEquipped!==g.schoolID)return null;const owned=H.grasp(a,g.schoolID);if(!owned||owned.rare<g.stage)return null;const q=Math.max(0,...owned.slot.map(id=>g.trickIDs.indexOf(Number(id))+1));return q?values(key,q):null;}
  function record(c,t){if(!c)return null;c.fourTargets||=new Map();if(!c.fourTargets.has(t))c.fourTargets.set(t,{});return c.fourTargets.get(t);}
  function temporary(attr,bonus,fn,final=false){if(!bonus)return fn();const add=final?'addFinalBonus':'addRawBonus',remove=final?'removeFinalBonus':'removeRawBonus';attr[add](bonus);try{return fn();}finally{attr[remove](bonus);}}
  const bag=a=>H.state(a).four||(H.state(a).four={});
  function states(a){const result=[];for(let n=a.statusEffects.begin();n.data;n.next())result.push(n.data);return result;}
  function solo(a){
    const bs=a.battleSystem,b=bag(a),g=bs?.groupContext;
    if(bs?.isPartner||(bs?.entityAs?.length||1)>1||(bs?.entityBs?.length||1)>1||g&&(!g.players||!g.enemies||Object.keys(g.players).length!==1||Object.keys(g.enemies).length!==1||Object.keys(g.partners||{}).length>0))b.multiplayer=true;
    return !!bs&&!b.multiplayer;
  }
  function clearGuard(s){if(s.localFourGuard)s.target.fdmgBonus.removeRawBonus(s.localFourGuard);s.localFourGuard=null;}
  const syncDefense=H.equipmentRule(function(a,ending=false){const b=bag(a),p=!ending&&param(a,'fumosuo5'),n=p&&[1034,1117].includes(a.neigongSkillID)?p.defenseBonusPercent:0;if(b.defenseValue===n)return;if(b.defense)a.defense.removeFinalBonus(b.defense);b.defense=n?new Final(0,n/100):null;b.defenseValue=n;if(b.defense)a.defense.addFinalBonus(b.defense);});
  const cleanup=H.equipmentRule(function(a,reason){for(const [key,mantra]of [['tougu','qishang3'],['chuanzhen','xiuju4']]){if(cf.dic.localFinalGraspVersion)continue;const s=H.getState(a,data.ids[key]),p=param(a,mantra);if(s&&(reason==='battle'||a.isDead||!p||p.grade!==s.localFivePower))H.removeState(a,s.id,'qualification');}
    for(const s of states(a)){const key=s.localFour?.key,group={guard:'tangshi3',wine:'tangshi2'}[key];if(group){const p=param(a,group);if(reason==='battle'||a.isDead||!p||p.grade!==s.localFour.grade){clearGuard(s);delete s.localFour;}}}
    syncDefense(a,reason==='battle'||a.isDead);
  });
  function publicState(a,target,key,p,turns){const id=data.ids[key],old=H.getState(target,id),caster=old&&old.localFivePower>p.grade?old.caster:a;return H.addState(target,id,{caster,skillID:key==='shimai'?1791:1984,turns,power:p.grade,dataN:key==='shimai'?[-p.magicVulnerabilityPercent]:[]});}
  function parentKind(id,caster,target,skillID){
    if(id===1051&&skillID===1957)return ['drunk',param(caster,'tangshi2')];
    if(id===1909&&skillID===1325)return ['bleed',param(caster,'xiuju2')];
    if(id===2195&&skillID===1956)return ['harder',param(caster,'tangshi5')];
    if(id>=2173&&id<=2177&&target===caster&&skillID>=1941&&skillID<=1945)return ['guard',param(caster,'tangshi3')];
    if(id>=2163&&id<=2172&&target===caster)return ['wine',param(caster,'tangshi2')];
    return [];
  }
  let receivedGold=false;
  H.wrap(SF,'createStatusEffect',function(original,args){
    if(!receivedGold&&H.additions()&&args[0]===2263&&[1984,1988].includes(Number(args[3]))&&param(args[1],'fumosuo3')&&active(H.current(args[1]))&&solo(args[1]))args[0]=2422;
    const s=original.apply(this,args);if(!enabled())return s;
    const [key,p]=parentKind(s.id,s.caster,s.target,s.pSkillID);if(p)s.localFour={key,grade:p.grade};
    if(H.additions()&&key==='guard'&&p){
      const apply=s.apply,dispose=s.dispose;
      s.apply=function(){apply.call(this);clearGuard(this);const q=this.localFour&&param(this.target,'tangshi3');if(q&&q.grade===this.localFour.grade){this.localFourGuard=new Raw(q.selfA-this.dataM[0]);this.target.fdmgBonus.addRawBonus(this.localFourGuard);}};
      s.dispose=function(){try{return dispose.call(this);}finally{clearGuard(this);}};
    }
    // Bind additional contributions to the original status, including refresh,
    // resistance and disposal. No independent child can outlive its parent.
    if([1051,1909,2195].includes(s.id)){
      const apply=s.apply,dispose=s.dispose;
      s.apply=function(){const x=this.localFour;apply.call(this);if(x?.key==='bleed'||x?.key==='harder'){const p=values(x.key==='bleed'?'xiuju2':'tangshi5',x.grade);this.localFourDefense=new Final(x.key==='bleed'?-p.bleedingFixedDefenseDown:0,x.key==='harder'?-p.harderExtraDefenseDownPercent/100:0);this.target.defense.addFinalBonus(this.localFourDefense);}};
      s.dispose=function(){try{return dispose.call(this);}finally{if(this.localFourDefense)this.target.defense.removeFinalBonus(this.localFourDefense);this.localFourDefense=null;}};
    }
    return s;
  });
  H.wrap(req('MpRecoverOverTimeEf').prototype,'takeEffect',function(original,args){const p=enabled()&&this.localFour?.key==='wine'&&param(this.caster,'tangshi2');if(!p||p.grade!==this.localFour.grade)return original.apply(this,args);
    // Native level curves and the two Taibai channels already select the base.
    // Scale that candidate once, before the native recovery restrictions.
    if(!this.target.hasEffectType(238)){const base=this.target.mp.finalValue*(this.dataN[0]||0)/100+(this.dataM[0]||0);this.target.recoverMp(Math.floor(base*p.nativeWineRecoveryMultiplier));}
  });
  H.wrap(DS,'get',function(original,args){const value=original.apply(this,args),a=this.owner;if(!enabled()||!a)return value;const key=args[0];
    if(key==='Cost'){
      const group={1131:'qishang4',1142:'tangshi4',1956:'tangshi5',1799:'xiuju4'}[this.id],p=group&&param(a,group);if(p)return p.baseCost;
      const f=param(a,'fumosuo2');if(f&&[1984,1988].includes(this.id))return f.zhenmoBaseCost;if(f&&this.id===1985)return f.fumoBaseCost;
    }
    if(key==='CD'&&this.id===1131){const p=param(a,'qishang4');if(p)return p.cooldown;}
    if(H.additions()){
      const group=this.id===1142?'tangshi4':this.id===1956?'tangshi5':this.id===1799?'xiuju4':this.id>=1941&&this.id<=1945?'tangshi3':null,p=group&&param(a,group);
      if(p&&key==='CD')return p.cd;
      if(p&&key==='Cost'&&group==='tangshi3')return p.cost;
    }
    return value;
  });
  H.wrap(DS,'dmgAlgorithm',function(original,args){if(!enabled())return original.apply(this,args);const a=this.owner,t=args[0],c=H.current(a),r=c?.dSkill===this?record(c,t):null;syncDefense(t);
    const q=this.id===1088&&param(a,'qishang2'),fixed=q?(t.hp.finalValue>t.hp.limit?q.injuredTargetFixedDefenseIgnore:q.uninjuredTargetFixedDefenseIgnore):0;
    const f=this.id===1985&&active(c)&&param(a,'fumosuo4'),night=H.additions()&&this.id===1142&&active(c)&&param(a,'tangshi4'),ignore=(f&&r?.gold?f.conditionalDefenseIgnorePercent:0)+(night?.ignoreDefense||0);
    const guard=param(t,'tangshi3')&&states(t).find(s=>s.localFour?.key==='guard');
    const r2=guard&&active(c)&&a!==t?values('tangshi3',guard.localFour.grade).activeIncomingR2Points:0;
    const defense=param(t,'fumosuo5'),protect=defense&&t.neigongSkillID===1119&&a!==t?defense.damageReductionPoints:0;
    return temporary(t.defense,fixed||ignore?new Final(-fixed,-ignore/100):null,()=>temporary(t.finalDmgRd2,r2?new Raw(r2):null,()=>temporary(a.fdmgBonus,protect?new Raw(-protect):null,()=>original.apply(this,args))),true);
  });
  H.wrap(Skill,'dmgPostProcess',function(original,args){const c=H.current(this._performer);if(c?.skill===this&&c.fourPierce&&enabled())args[0]*=1+c.fourPierce/100;return original.apply(this,args);});
  // Preserve original Spell42 callbacks but clean their temporary contributions
  // even when a native target calculation aborts before afterCastOnTarget.
  H.wrap(req('Spell42').prototype,'applyToSkill',function(original,args){const result=original.apply(this,args);if(enabled()&&this.id>=10138&&this.id<=10157){const callback=this.callback,spell=this,ds=args[0];const i=ds.beforeCastOnTarget.indexOf(callback);if(i>=0)ds.beforeCastOnTarget[i]=this.callback=function(...values){const c=H.current(spell.owner);if(c){c.fourConditional||=new Set();c.fourConditional.add(spell);}return callback.apply(this,values);};}return result;});
  H.wrap(Skill,'runTurn',function(original,args){const a=args[0];try{return original.apply(this,args);}finally{cleanup(a);}});
  for(const method of ['start','setEquippedSkill','restEnableskillGrasp','setSkill'])H.wrap(Entity,method,function(original,args){const result=original.apply(this,args);cleanup(this);return result;});
  for(const recorder of [req('BattleInfoRecorder'),req('BtInfoRecorder').BtInfoRecorder])H.wrap(recorder,'findBuffs',function(original,args){const result=original.apply(this,args);if(enabled())data.projectStates(args[0],args[1],args[2]);return result;});
  H.subscribe({
    battleStart(e){solo(e.actor);if(H.additions()){const p=param(e.actor,'xiuju4');if(p)H.addState(e.actor,data.ids.chuanzhen,{skillID:1799,power:p.grade,stacks:7,dataN:[38],dataM:[p.openingDamagePerStack]});}},
    cleanup(e){cleanup(e.actor,e.reason);},actionStart(e){cleanup(e.actor);},
    castStart(e){if(!enabled())return;const c=e.cast,a=e.actor;cleanup(a);if(!active(c))return;
      if(c.skillID===1131&&param(a,'qishang3')){const s=H.getState(a,data.ids.tougu);if(s){const p=values('qishang3',s.localFivePower);c.fourTougu={hit:s.numOverlap*p.nextHit,k:s.numOverlap*p.nextKPercent};H.removeState(a,s.id);}}
      if(!H.additions()&&c.skillID===1799&&param(a,'xiuju4')&&solo(a)){const s=H.getState(a,data.ids.chuanzhen);c.fourPierce=(s?.numOverlap||0)*e.dSkill.bonusPerSeg;}
      if(H.additions()&&c.ultimate&&param(a,'xiuju4')&&!c.action.automatic)c.fourOpening=H.getState(a,data.ids.chuanzhen);
    },
    targetStart(e){if(!enabled())return;const r=record(e.cast,e.target);if(r.started)return;r.started=true;r.injury=e.target.hp.finalValue-e.target.hp.limit;r.gold=!!(H.getState(e.target,2263)||H.getState(e.target,2422));r.poem=!!(H.getState(e.target,1051)||H.getState(e.target,2185));r.fushen=H.getState(e.target,data.ids.fushen);},
    hit(e){if(!enabled()||e.skillID!==1327||!param(e.actor,'xiuju3'))return;const r=record(e.cast,e.target);r.needles=Math.min(5,H.getState(e.target,2831)?.numOverlap||0);},
    targetEnd(e){
      const c=e.cast,r=record(c,e.target);if(!e.completed)for(const spell of c?.fourConditional||[])if(spell.bonus){spell.owner.id2AttributeDic[spell.get('parameterN')[0]].removeFinalBonus(spell.bonus);spell.bonus=null;}
      if(!enabled()||!e.completed||!active(c)||!e.hits.some(valid))return;
      if(r.fushen&&!r.goldProc&&H.getState(e.target,data.ids.fushen)===r.fushen&&e.actor!==e.target){r.goldProc=true;const p=values('fumosuo3',r.fushen.localFivePower);if(H.rand(e.actor)*100<p.addGoldChance){const previous=receivedGold;receivedGold=true;let s;try{s=SF.createStatusEffect(p.receivedHitGoldID,r.fushen.caster,e.target,1984);}finally{receivedGold=previous;}e.target.addStatusEffect(s);}}
      const p=param(e.actor,'fumosuo3');if(p&&[1984,1988].includes(c.skillID)&&!r.bound){r.bound=true;publicState(e.actor,e.target,'fushen',p,3);}
      if(c.skillID===1088&&e.target===c.primary&&!r.tougu&&param(e.actor,'qishang3')&&e.target.hp.finalValue-e.target.hp.limit<=r.injury){r.tougu=true;const p=param(e.actor,'qishang3'),old=H.getState(e.actor,data.ids.tougu);H.addState(e.actor,data.ids.tougu,{skillID:1088,turns:3,power:p.grade,stacks:Math.min(2,(old?.numOverlap||0)+1)});}
      if(c.skillID===1956&&param(e.actor,'tangshi5')&&!r.penetrated){r.penetrated=true;H.penetrate(e.actor,e.target,param(e.actor,'tangshi5').onHitPenetrateTurns,1956);}
      if(c.skillID===1326&&param(e.actor,'xiuju5')&&!r.fractured){r.fractured=true;const p=param(e.actor,'xiuju5');H.addState(e.target,H.data.buffIDs.suijia,{caster:e.actor,skillID:1326,turns:3,power:p.defenseDownPercent,dataN:[10],dataM:[-p.defenseDownPercent]});}
    },
    castEnd(e){if(!enabled()||!active(e.cast)||e.actor.isDead)return;
      if(e.skillID===1791){const p=param(e.actor,'qishang5');if(p)publicState(e.actor,e.primary,'shimai',p,3);}
      if(!H.additions()&&e.skillID===1799&&param(e.actor,'xiuju4')&&solo(e.actor)){const old=H.getState(e.actor,data.ids.chuanzhen);H.addState(e.actor,data.ids.chuanzhen,{skillID:1799,power:param(e.actor,'xiuju4').grade,stacks:Math.min(3,(old?.numOverlap||0)+1)});}
      const opening=e.cast.fourOpening;
      if(H.additions()&&opening&&H.getState(e.actor,data.ids.chuanzhen)===opening){
        const p=param(e.actor,'xiuju4'),left=opening.numOverlap-1;H.removeState(e.actor,opening.id);
        if(left>0&&p)H.addState(e.actor,opening.id,{skillID:1799,power:p.grade,stacks:left,dataN:[38],dataM:[p.openingDamagePerStack]});
      }
    },
    stateBeforeAdd(e){if(!enabled())return;const old=e.previous?.localFour,x=e.state.localFour;if(old&&(!x||old.grade>x.grade)){e.state.localFour={...old};e.state.caster=e.previous.caster;e.state._dn=e.previous.dataN.slice();e.state._dm=e.previous.dataM.slice();}
      if(e.state.localFour?.key==='drunk')e.state.cantBeDispersed=true;
    },
    stateAdded(e){if(!enabled())return;if(e.state.localFour?.key==='drunk')H.retimeState(e.target,e.state,3);},
    actionEnd(e){if(!enabled())return;const s=H.getState(e.actor,1051);if(s?.localFour?.key==='drunk'&&s.localFiveCreationAction!==e.action.id){const p=values('tangshi2',s.localFour.grade),n=Math.floor(e.actor.hp.remaining*p.drunkCurrentHpDamagePercent/100);if(n>0)s.caster.dealDamage(n,e.actor,1957);}if(e.actor.isDead)cleanup(e.actor);},
    hitRate(e){if(!enabled()||!family(e.actor,e.skillID))return;const key={1088:'qishang1',1096:'tangshi1',1325:'xiuju1',1983:'fumosuo1'}[e.actor.attackSkillEquipped],p=param(e.actor,key);if(p)e.add+=p.extraHit||p.totalHit;
      if(e.skillID===1131&&e.cast?.dSkill===e.dSkill)e.add+=e.cast.fourTougu?.hit||0;
      const extra=param(e.actor,e.skillID===1956?'tangshi5':e.skillID===1799?'xiuju4':'');if(extra)e.add+=extra.extraHit;
      if(H.additions()&&e.skillID===1142&&active(e.cast))e.add+=param(e.actor,'tangshi4')?.extraHit||0;
    },
    pozhao(e){if(!family(e.actor,e.skillID))return;const p=param(e.actor,{1088:'qishang1',1096:'tangshi1',1325:'xiuju1',1983:'fumosuo1'}[e.actor.attackSkillEquipped]);if(p)e.add+=p.extraPozhao||p.totalPozhao;},
    qualification(e){const p=param(e.actor,{1088:'qishang1',1096:'tangshi1',1325:'xiuju1',1983:'fumosuo1'}[e.actor.attackSkillEquipped]);if(p){e.hit+=p.extraHit||p.totalHit;e.parry+=p.extraPozhao||p.totalPozhao;}},
    damage(e){if(!enabled()||!family(e.actor,e.skillID))return;const c=H.current(e.actor),r=c?.dSkill===e.dSkill?record(c,e.target):null;
      const key={1131:'qishang4',1957:'tangshi2',1142:'tangshi4',1985:'fumosuo4'}[e.skillID],p=key&&param(e.actor,key);if(p&&(e.skillID!==1985||active(c)))e.add+=p.extraKPercent/100;
      if(e.skillID===1131&&c?.dSkill===e.dSkill)e.add+=(c.fourTougu?.k||0)/100;
      const poem=e.skillID===1956&&param(e.actor,'tangshi5');if(poem){e.add+=(poem.baseKPercent||0)/100;if(r?.poem)e.add+=poem.conditionalKPercent/100;}
      const needles=e.skillID===1327&&param(e.actor,'xiuju3');if(needles&&r?.needles)e.add+=r.needles*needles.extraTiandiKPerDetonatedNeedlePercent/100;
    }
  });
  H.wrap(Entity,'dealDamage',function(original,args){try{return original.apply(this,args);}finally{if(args[1]?.isDead)cleanup(args[1],'battle');}});
  H.fourSchool={param,solo,syncDefense,publicState};return H;
});
