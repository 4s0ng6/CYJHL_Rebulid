(function(factory){if(typeof module==='object'&&module.exports)module.exports=factory;else (globalThis.LocalGame||={}).installNativeSchoolCombat=factory;})(function install(req,data){
  'use strict';
  const cf=req('CFMgr'),H=cf.localFiveSchoolCombat;
  const xuanming=actor=>cf.localInnerFusionMatches?.(actor,1125)??(actor.neigongSkillID===1125);
  const snowScale=actor=>xuanming(actor)?1.5:1;
  if(!H)throw Error('原门领悟缺少战斗桥接');
  if(H.nativeSchoolInstalled)return H;
  H.nativeSchoolInstalled=true;
  const DS=req('DataSkill').prototype,Skill=req('Skill').prototype,Entity=req('BattleEntity').prototype;
  const Raw=req('RawBonus'),Final=req('FinalBonus'),ids=data.ids,counters=[],cleanseDeath=Symbol('cleanse-death');
  const enabled=()=>[data.VERSION,data.PREVIOUS_VERSION].includes(cf.dic.localNativeSchoolVersion);
  const bag=a=>H.state(a).nativeSchool||(H.state(a).nativeSchool={});
  const values=(key,q)=>H.parameters(key,q,data.params(key,q,cf.dic.localNativeSchoolVersion));
  const family=(a,id)=>data.families[a?.attackSkillEquipped]?.includes(Number(id));
  function param(a,key){
    if(!a||!enabled())return null;
    const g=data.group(key);if(!g)return null;
    const owned=H.grasp(a,g.schoolID);
    if(a.attackSkillEquipped!==g.schoolID||!owned||owned.rare<g.stage)return null;
    const q=Math.max(0,...owned.slot.map(id=>g.trickIDs.indexOf(Number(id))+1));
    return q?values(key,q,cf.dic.localNativeSchoolVersion):null;
  }
  function context(ds){return counters.findLast(c=>c.dSkill===ds)||H.current(ds.owner);}
  function record(c,target){if(!c)return null;c.nativeTargets||=new Map();let r=c.nativeTargets.get(target);if(!r){r={};c.nativeTargets.set(target,r);}return r;}
  const MpDataSkill=req('MpDataSkill');
  function compare(c,ds,target){
    const p=param(ds.owner,'poshi');
    if(!p||!family(ds.owner,ds.id))return null;
    const r=record(c,target)||{};
    if(r.wisdom===undefined){
      r.wisdom=ds.owner.perception.finalValue>=target.perception.finalValue;
      r.inner=!!p.innerIgnore&&MpDataSkill.mpContest(ds.owner,target);
    }
    return r;
  }
  function temporary(attr,bonus,fn,final=false){if(!attr||!bonus)return fn();const add=final?'addFinalBonus':'addRawBonus',remove=final?'removeFinalBonus':'removeRawBonus';attr[add](bonus);try{return fn();}finally{attr[remove](bonus);}}
  function stateList(a){const out=[];for(let n=a.statusEffects.begin();n.data;n.next())out.push(n.data);return out;}
  const hit=h=>!h.dodged&&!h.parry&&!h.specialparry&&!h.contestFailed&&!h.transfer&&!h.resolved;
  const active=c=>c?.active&&c.action?.kind==='active';
  const cleanup=H.equipmentRule(function(a,reason){
    for(const key of ['pengjin','shazhen']){const s=H.getState(a,ids[key]),p=param(a,key);if(reason==='battle'||a.isDead||!p||H.additions()&&s&&s.localFivePower!==p.grade)H.removeState(a,ids[key],'qualification');}
    // A quality switch cannot upgrade layers accumulated with the old mantra.
    const s=H.getState(a,ids.shazhen),p=param(a,'shazhen');if(s&&s.localFivePower!==p?.grade)H.removeState(a,ids.shazhen,'qualification');
  });
  function cleanse(a){
    const candidates=stateList(a).filter(s=>s.Type===1&&s.dispersable);
    for(const s of candidates){if(H.getState(a,s.id)===s)H.removeState(a,s.id,'cleanse');if(a.isDead)break;}
  }
  function addPoshi(a,target,p,skillID){
    const old=H.getState(target,ids.poshi),q=Math.max(p.grade,old?.localFivePower||0),v=values('poshi',q);
    return H.addState(target,ids.poshi,{caster:a,skillID,turns:v.turns,power:q,stacks:1,dataM:[-v.resist]});
  }
  function addFormation(a){
    const p=param(a,'shazhen');if(!p||a.isDead)return;
    const existing=H.getState(a,ids.shazhen)?.localNativeLayers||0;
    if(existing>=p.maxStacks)return;
    const n=existing+1;
    const s=H.addState(a,ids.shazhen,{skillID:1268,power:p.grade,dataN:[p.f*n]});
    if(s){s.localNativeLayers=n;s.permanent=true;s.numRounds=0;}
  }
  function postTarget(c,target,hits){
    if(!enabled()||!c||!family(c.actor,c.skillID))return;
    const r=record(c,target),valid=hits.some(hit);if(!valid)return;
    const p=param(c.actor,'poshi');
    if(p&&(!p.debuffOnUltimateOnly||c.dSkill.get('Type1')>=3)&&(r.wisdom||r.inner)&&!r.poshiDone&&!target.isDead){r.poshiDone=true;addPoshi(c.actor,target,p,c.skillID);}
    const pierce=param(c.actor,'chuanxin');
    if(!target.isDead&&active(c)&&c.skillID===1274&&pierce&&!r.pierceDone){r.pierceDone=true;H.penetrate(c.actor,target,pierce.penetrateTurns,1274);}
    const drain=param(c.actor,'changhong');
    if(active(c)&&drain&&H.rivals(c.actor,target)&&target.mp.limit>0&&c.actor.mp.limit>0&&!c.actor.isDead){
      const a=c.actor, bonus=(snowScale(a)-1)*100;
      r.drainedHits||=new Set();
      for(const packet of hits){
        if(!hit(packet)||r.drainedHits.has(packet))continue;
        r.drainedHits.add(packet);
        const before=target.mp.remaining;
        if(before<=0)continue;
        const debit=req('StatusEffectFactory').createStatusEffect(drain.drainBuffID,a,target,c.skillID);
        debit.nBonus=bonus;
        debit.mBonus=bonus;
        debit.takeEffect();
        const lost=before-target.mp.remaining;
        if(lost>0)a.recoverMp(lost);
      }
    }
  }
  function refund(c){const p=param(c.actor,'shengsi');if(!c.nativeComplete||!p||!c.nativeRefund||c.nativeRefunded)return;c.nativeRefunded=true;c.actor.recoverMp(Math.floor((c.nativePaid||0)*p.refund/100));}
  // Modifier ownership is local to the affected native passives. Their child
  // immunity, counter and weight-reduction effects still attach natively.
  H.wrap(req('Ef139').prototype,'apply',function(original,args){if(enabled()&&this.id>=2234&&this.id<=2238){this.localNativeWeight=true;return;}return original.apply(this,args);});
  H.wrap(req('Ef139').prototype,'dispose',function(original,args){if(this.localNativeWeight)return;return original.apply(this,args);});
  H.wrap(req('Ef140').prototype,'trigger',function(original,args){if(enabled()&&this.id>=2224&&this.id<=2233)return;return original.apply(this,args);});
  function wajie(target,attr){return stateList(target).filter(s=>s.id>=2224&&s.id<=2233&&s.dataM[0]===attr).reduce((n,s)=>n+s.dataM[1]*s.numOverlap,0);}
  H.wrap(DS,'testHit',function(original,args){const n=enabled()&&this.id===1151?wajie(args[0],8):0;return temporary(args[0].dodge,n?new Raw(n):null,()=>original.apply(this,args));});
  H.wrap(DS,'get',function(original,args){const value=original.apply(this,args);if(!this.owner||!enabled())return value;
    const [key]=args,id=this.id;if(key!=='Cost'&&key!=='CD')return value;
    const k={1151:'suigu',1958:'jieniu',1959:'yuqi',1259:'cibei',1792:'wubian'}[id],p=k&&param(this.owner,k);
    if(key==='Cost'){
      if(p)return p.cost;
      const t=param(this.owner,'dantian');if(t&&[1035,1036,1037,1038].includes(id))return value*(1-t.costReduction/100);
    }
    if(key==='CD'&&p?.cd!==undefined)return p.cd;
    if(key==='CD'&&id===1273){const formation=param(this.owner,'shazhen');if(formation){const c=H.current(this.owner),action=H.state(this.owner).action,queued=this.owner._skillCD2Add.includes(id),snapshot=c?.skillID===id?c.nativeShazhenReduction:queued&&!action?.ended?action?.nativeShazhenReduction:undefined;const reduction=snapshot??((H.getState(this.owner,ids.shazhen)?.localNativeLayers||0)>=formation.cooldownThreshold?formation.cooldownReduction:0);return value-reduction;}}
    return value;
  });
  // Only native ordinary parry is skipped. Its special intercept branches
  // (including Effect280) remain ahead of this decision.
  H.wrap(DS,'testParry',function(original,args){const t=args[0],p=param(this.owner,'chuanxin');
    const special=t.ef280Data?.length||((!this.owner.ef290State.length||!this.owner.ef290State[1])&&t.specialTestParrySkillID[this.owner.battleID]);
    if(p&&family(this.owner,this.id)&&!special)return false;
    return original.apply(this,args);
  });
  H.wrap(Skill,'testParry',function(original,args){const result=original.apply(this,args),p=param(this._rival,'pengjin');
    if(result&&p&&!this._rival.ef280Data?.length&&!this._rival.specialTestParrySkillID[this._performer.battleID])H.addState(this._rival,ids.pengjin,{turns:H.additions()?3:2,power:p.grade,skillID:1000});
    return result;
  });
  H.wrap(req('BattleUtils'),'testResolve',function(original,args){const a=args[0],p=param(a,'resolve');if(!p)return original.apply(this,args);
    const c=H.current();if(H.getState(a,ids.resolveCD)||c?.action?.nativeResolved?.has(a))return false;
    const success=original.apply(this,args);if(success&&c){c.action.nativeResolved||=new Set();c.action.nativeResolved.add(a);c.nativeResolvePending=a;const peng=H.additions()&&param(a,'pengjin');if(peng)H.addState(a,ids.pengjin,{turns:3,power:peng.grade,skillID:1000});}return success;
  });
  H.wrap(Entity,'addStatusEffect',function(original,args){const c=H.current();if(args[0]?.id===1968&&c?.nativeResolvePending===this&&param(this,'resolve')){
    H.addState(this,ids.resolveCD,{turns:1,skillID:1000});return;
  }return original.apply(this,args);});
  H.wrap(DS,'applyDamage',function(original,args){const c=context(this),pending=c?.nativeResolvePending;const result=original.apply(this,args);
    if(pending&&args[1]===this.owner){c.action.nativeResolveGuard||=new Set();c.action.nativeResolveGuard.add(pending);c.nativeResolvePending=null;}return result;
  });
  let damageContext=null;
  H.wrap(DS,'dmgAlgorithm',function(original,args){if(!enabled())return original.apply(this,args);
    const target=args[0],a=this.owner,c=context(this),previous=damageContext;damageContext={ds:this,useMp:!!args[3]};let ignore=0,r2=0;
    if(family(a,this.id)){
      if(param(a,'daizai'))for(let id=2234;id<=2238;id++){const s=H.getState(a,id);if(s?.localNativeWeight){ignore+=s.getBonusValue();break;}}
      const y=this.id===1038&&param(a,'yinyang');if(y)ignore+=y.ignore;
      const yuqi=this.id===1959&&param(a,'yuqi');if(yuqi)ignore+=Number(cf.getItem(10859+yuqi.grade,'skill_Trick').parameterN[0]);
      const p=param(a,'poshi'),contest=p&&compare(c,this,target);
      if(contest?.wisdom)ignore+=p.ignore??(this.get('Type1')<3?p.normalIgnore:p.ultimateIgnore);
      if(contest?.inner)ignore+=p.innerIgnore;
    }
    if(this.id===1151)r2+=wajie(target,49);
    const resolve=param(target,'resolve');
    if(resolve&&active(c)&&c.actor===a&&a!==target&&args[1].get('SpecialLogic')!==1&&c.nativeResolvePending!==target){
      if(c.action.nativeResolveGuard?.has(target))r2+=resolve.remainingR2;
      else if(!this.get('Iscloseatk')||this.mustHit||args[1].get('Special')===3)r2+=resolve.ineligibleR2;
    }
    try{return temporary(target.defense,ignore?new Final(0,-ignore/100):null,()=>temporary(target.finalDmgRd2,r2?new Raw(r2):null,()=>original.apply(this,args)),true);}
    finally{damageContext=previous;}
  });
  H.wrap(DS,'doDamage',function(original,args){const a=this.owner,p=this.id===1259&&param(a,'cibei'),s=param(a,'yunxia');let add=p?.reflect||0;
    if(s&&family(a,this.id)&&!a._unarmedWeapon){let native=0;for(let id=3186;id<=3190;id++)if(H.getState(a,id))native=Math.max(native,Number(H.getState(a,id).dataM[0]));add+=Math.max(0,s.reflect-native);}
    const melt=this.id===1408&&param(a,'rongjin'), reflect=melt?.reflect?snowScale(a)*melt.reflect:0;
    const calculate=()=>temporary(a.internalForceReverseDamageReduction,add?new Raw(add):null,()=>original.apply(this,args));
    if(!reflect)return calculate();
    const before=a.antiRetaRatio;a.antiRetaRatio+=reflect;
    try{return calculate();}finally{a.antiRetaRatio=before;}
  });
  H.wrap(req('DeathRuneState').prototype,'applyEffectDmg',function(original,args){
    if(this.id!==1076||this.pSkillID!==1126)return original.apply(this,args);
    const a=this.caster,target=this.target,curse=param(a,'shengsi'),drain=param(a,'changhong');
    if(curse)args[0]=Math.floor(args[0]*(100+curse.postDamage)/100);
    const before=target.hp.remaining+target.sd.remaining,result=original.apply(this,args);
    if(drain&&before>target.hp.remaining+target.sd.remaining){
      const loss=Math.min(target.mp.remaining,Math.floor(target.mp.limit*drain.postDrain*snowScale(a)/100));
      target.mp.remaining-=loss;
    }
    return result;
  });
  // Counterattacks use DataSkill directly, without a Skill.runTurn. Give them
  // a target context while keeping them outside active-action counters.
  H.wrap(DS,'doDamageAndSE',function(original,args){if(!enabled()||!family(this.owner,this.id))return original.apply(this,args);
    const current=H.current(this.owner);
    if(current?.dSkill===this){const p=this.id===1274&&active(current)&&param(this.owner,'chuanxin'),r=p&&record(current,args[0]);
      // This native entry is reached after hit, intercept and contest checks,
      // but before calculateDmg; armor affects this hit without extra ignore.
      if(p&&!r.armorDone){r.armorDone=true;H.addState(args[0],H.data.buffIDs.suijia,{caster:this.owner,skillID:1274,turns:p.armorTurns,power:p.armor});}
      return original.apply(this,args);
    }
    const target=args[0],outer=H.current(),c={actor:this.owner,target,primary:target,dSkill:this,skillID:this.id,active:false,action:outer?.action};counters.push(c);compare(c,this,target);
    try{const result=original.apply(this,args);if(result&&typeof result==='object')postTarget(c,target,[{}]);return result;}finally{counters.pop();}
  });
  function paidPost(target,before,action){
    if(action&&!action.ended&&target.mp.remaining<before){
      const post=H.getState(target,1076);
      if(post?.pSkillID===1126)action.nativePaidPost=post;
    }
  }
  function addPostCurse(carrier){
    const target=carrier.target,s=req('StatusEffectFactory').createStatusEffect(carrier.dataN[0],target,target,carrier.pSkillID);
    if(target.addStatusAtOnce(s))target.eventBus.dispatch('statusEffectAdded',s);
  }
  H.wrap(Entity,'consumeMp',function(original,args){
    const c=H.current(this),before=this.mp.remaining,result=original.apply(this,args);
    if(c?.active){
      c.nativeMpBefore??=before;c.nativePaid=(c.nativePaid||0)+Math.max(0,before-this.mp.remaining);
      paidPost(this,before,c.action);
    }
    return result;
  });
  H.wrap(Entity,'breathe',function(original,args){
    const before=this.mp.remaining,result=original.apply(this,args);
    paidPost(this,before,H.state(this).action);
    return result;
  });
  const actionEffect=req('Ef144').prototype;
  H.wrap(actionEffect,'takeRoundsEffect',function(original,args){
    if(!cf.dic.buff[this.id]?.localSnowCurseOnSpend)return original.apply(this,args);
    const action=H.state(this.target).action,post=H.getState(this.target,1076);
    if(post&&post===action?.nativePaidPost){delete action.nativePaidPost;addPostCurse(this);}
  });
  // Use the actual cast and recipient. The native opponent action flag is
  // shared by other absorption effects and cannot identify whale hand alone.
  H.wrap(actionEffect,'oppTurnUpdate',function(original,args){
    if(!cf.dic.buff[this.id]?.localSnowWhale)return original.apply(this,args);
  });
  H.wrap(Skill,'runTurn',function(original,args){try{return original.apply(this,args);}catch(error){if(error===cleanseDeath)return false;throw error;}});
  H.wrap(req('StatusEffectFactory'),'createStatusEffect',function(original,args){const s=original.apply(this,args);
    if(enabled()&&s.id===ids.poshi){const apply=s.apply,dispose=s.dispose;s.apply=function(){apply.call(this);this.localF=new Raw(-values('poshi',this.localFivePower).f*this.numOverlap);this.target.finalAtkBonus.addRawBonus(this.localF);};s.dispose=function(){try{return dispose.call(this);}finally{if(this.localF)this.target.finalAtkBonus.removeRawBonus(this.localF);this.localF=null;}};}
    return s;
  });
  for(const recorder of [req('BattleInfoRecorder'),req('BtInfoRecorder').BtInfoRecorder])H.wrap(recorder,'findBuffs',function(original,args){const result=original.apply(this,args);if(enabled())data.projectStates(args[0],args[1],args[2]);return result;});
  H.subscribe({
    cleanup(e){cleanup(e.actor,e.reason);},
    actionStart(e){cleanup(e.actor);},
    castStart(e){const c=e.cast,a=e.actor;if(!enabled())return;cleanup(a);
      if(active(c)&&c.skillID===1273){const p=param(a,'shazhen');if(p){c.nativeShazhenReduction=(H.getState(a,ids.shazhen)?.localNativeLayers||0)>=p.cooldownThreshold?p.cooldownReduction:0;c.action.nativeShazhenReduction=c.nativeShazhenReduction;}}
      if(active(c)&&[1035,1036,1037,1038].includes(c.skillID)){const s=H.getState(a,ids.pengjin);if(s&&param(a,'pengjin')){c.nativePeng=values('pengjin',s.localFivePower).k;H.removeState(a,ids.pengjin);}}
      const p=active(c)&&c.skillID===1792&&param(a,'wubian');if(p&&(p.cleanse>=100||H.rand(a)*100<p.cleanse)){cleanse(a);c.nativeCleansed=true;if(a.isDead)throw cleanseDeath;}
      if(active(c)&&[1083,1408].includes(c.skillID)&&param(a,'changhong'))c.nativeMpRatio=a.mp.limit>0?Math.max(0,Math.min(1,(c.nativeMpBefore??a.mp.remaining)/a.mp.limit)):0;
    },
    targetStart(e){if(!enabled())return;compare(e.cast,e.dSkill,e.target);const c=e.cast;
      if(c.nativeMpRatio!==undefined){const r=record(c,e.target);if(r.mpRatio===undefined)r.mpRatio=e.target.mp.limit>0?Math.max(0,Math.min(1,e.target.mp.remaining/e.target.mp.limit)):c.nativeMpRatio;}
    },
    targetEnd(e){if(!e.completed)return;postTarget(e.cast,e.target,e.hits);
      if(e.skillID===1158&&active(e.cast)&&xuanming(e.actor)&&H.rivals(e.actor,e.target)){
        const carrier=H.getState(e.target,3223),r=record(e.cast,e.target);
        if(carrier&&cf.dic.buff[3223].localSnowWhale&&!r.whaleCurse&&H.getState(e.target,1076)?.caster===e.actor){
          r.whaleCurse=true;addPostCurse(carrier);
        }
      }
    },
    castEnd(e){const c=e.cast;c.nativeComplete=true;refund(c);if(active(c)&&c.skillID===1273)addFormation(e.actor);},
    stateResult(e){const c=e.cast;if(active(c)&&c.skillID===1126&&c.primary===e.target&&e.buffID===1076&&param(c.actor,'shengsi')&&!c.nativePostAttempt){c.nativePostAttempt=true;c.nativeRefund=!!e.immune;refund(c);}},
    hitRate(e){if(!family(e.actor,e.skillID))return;const key={1102:'butcherAccuracy',1000:'taijiAccuracy',1085:'rulaiAccuracy',1268:'bayinAccuracy',1083:'snowAccuracy'}[e.actor.attackSkillEquipped],p=key&&param(e.actor,key);if(p)e.add+=p.hit;
      const b=param(e.actor,'chuanxin');if(b)e.add+=Math.floor(e.actor.perception.finalValue/b.divisor);
      const y=e.skillID===1038&&param(e.actor,'yinyang'),s=e.skillID===1408&&param(e.actor,'rongjin');if(y)e.add+=y.hit;if(s)e.add+=s.hit*snowScale(e.actor);
    },
    pozhao(e){if(!family(e.actor,e.skillID))return;const key={1102:'butcherAccuracy',1000:'taijiAccuracy',1085:'rulaiAccuracy',1268:'bayinAccuracy',1083:'snowAccuracy'}[e.actor.attackSkillEquipped],p=key&&param(e.actor,key);if(p)e.add+=p.parry;},
    qualification(e){const key={1102:'butcherAccuracy',1000:'taijiAccuracy',1085:'rulaiAccuracy',1268:'bayinAccuracy',1083:'snowAccuracy'}[e.actor.attackSkillEquipped],p=key&&param(e.actor,key);if(p){e.hit+=p.hit;e.parry+=p.parry;}const b=param(e.actor,'chuanxin');if(b)e.hit+=Math.floor(e.actor.perception.finalValue/b.divisor);},
    damage(e){if(!family(e.actor,e.skillID))return;const c=context(e.dSkill),key={1151:'suigu',1958:'jieniu',1959:'yuqi',1792:'wubian'}[e.skillID],p=key&&param(e.actor,key);if(p)e.add+=p.k/100;
      if(active(c)&&c.nativePeng&&[1035,1036,1037,1038].includes(e.skillID))e.add+=c.nativePeng/100;
      const enhanced=e.skillID===1268&&param(e.actor,'qiren');if(enhanced&&damageContext?.ds===e.dSkill&&damageContext.useMp)e.add+=enhanced.k/100;
      const formation=param(e.actor,'shazhen'),s=H.getState(e.actor,ids.shazhen);if(formation&&s&&e.skillID===1273)e.add+=s.localNativeLayers*formation.k/100;
      const melt=e.skillID===1408&&param(e.actor,'rongjin');if(melt)e.add+=melt.damage*snowScale(e.actor)/100;
      const snow=param(e.actor,'changhong'),r=c?.nativeTargets?.get(e.target);if(snow&&active(c)&&c.nativeMpRatio!==undefined&&r&&r.mpRatio>0)e.add+=snow.k*snowScale(e.actor)/100*Math.max(0,c.nativeMpRatio-r.mpRatio);
    }
  });
  H.nativeSchool={param,addFormation,addPoshi,cleanse,context};
  return H;
});
