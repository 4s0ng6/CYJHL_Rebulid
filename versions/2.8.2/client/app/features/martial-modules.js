import {installFiveSchoolGrasp} from './five-school-grasp.js';

// Select the Cocos calculation and UI adapters from the authenticated role's
// server policy before decoding its skills. A changed ruleset needs fresh
// prototypes and entities, including those retained by a suspended battle.
export function installMartialModules({req,S}) {
  let engineMode,fusion,projection=null,projectionRevision=-1,projectionOwner,lastWarning;
  const skipColdAge=view=>!!view&&(view.suppressed||!view.traitIds?.includes('1124:3'));
  function coldAge(method, age, level) {
    const cap=parseInt(req('CFMgr').getItem(level,'level_sever')?.hanyugong,10);
    if(method==='checkRealAgeState')return cap<age;
    return Number.isFinite(cap) ? Math.min(age,cap) : age;
  }
  const own=req('RoleOtherInfo').RoleOtherInfo,card=req('RoleInfoUI').RoleInfoUI.prototype;
  for(const method of ['getRealAgeNum','checkRealAgeState']){
    const self=own[method],other=card[method];
    own[method]=function(){
      if(!S.localModules?.innerFusion||!projection)return self.apply(this,arguments);
      const entity=req('PlayerInfo').playerInfo.entity,age=entity.age.finalValue-this.buyAgeTime;
      if(skipColdAge(projection))return method==='checkRealAgeState'?false:age;
      if(!entity.getSkill(1124))return coldAge(method,age,entity.getSkillLv(1124));
      return self.apply(this,arguments);
    };
    card[method]=function(data,age,pills){
      if(skipColdAge(data?.innerFusion))return method==='checkRealAgeState'?false:age-pills;
      if(data?.localBorrowedColdLevel)return coldAge(method,age-pills,data.localBorrowedColdLevel);
      return other.apply(this,arguments);
    };
  }
  // Portraits and both battle renderers read the manual level directly.
  // Limit that read to the appearance calculation, without changing the
  // actor's level for moves borrowed from the same manual.
  const faces=req('MadUtilsTS').MadUtilsTS;
  for(const [renderer,method] of [[faces,'getFaceStr'],
    [req('AncBattleResLoader').AncBattleResLoader.prototype,'getRoleAgeNum'],
    [req('AncientActor').AncientActor.prototype,'getRoleAgeNum']]){
    const native=renderer[method];
    renderer[method]=function(actor,...args){
      if(!skipColdAge(fusion?.active(actor)))return native.call(this,actor,...args);
      const appearance=Object.create(actor);
      appearance.getSkillLv=(id,...params)=>Number(id)===1124?0:actor.getSkillLv(id,...params);
      return native.call(this,appearance,...args);
    };
  }
  // Use the same projected 道天诀 level for the native speed calculation
  // and the three panels that list the active training bonuses.
  const buffs=req('NonBattleBuffModel').NonBattleBuffModel,skills=req('SkillTable').SkillTable;
  const speedBonus=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(buffs),'speedBonus').get;
  function withTrainingLevel(read){
    if(!S.localModules?.innerFusion||!projection)return read();
    const original=skills.getSkillLevel,learned=original.call(skills,1113);
    const level=!projection.suppressed&&projection.traitIds.includes('1113:1')?
      (learned||original.call(skills,projection.skillId)):0;
    if(level===learned)return read();
    const own=Object.getOwnPropertyDescriptor(skills,'getSkillLevel');
    skills.getSkillLevel=function(id){return Number(id)===1113?level:original.apply(this,arguments);};
    try{return read();}finally{
      if(own)Object.defineProperty(skills,'getSkillLevel',own);
      else delete skills.getSkillLevel;
    }
  }
  Object.defineProperty(buffs,'speedBonus',{configurable:true,get(){
    return withTrainingLevel(()=>speedBonus.call(this));
  }});
  const projectedPanels=new WeakSet();
  for(const name of ['LiangongUI','SchoolLiangongUI','ONHookUI']){
    const panel=req(name)[name].prototype,render=panel.setBufferState;
    panel.setBufferState=function(){
      if(S.localModules?.innerFusion&&projection)projectedPanels.add(this);
      else if(!projectedPanels.delete(this))return render.apply(this,arguments);
      // Two native panels leave the previous text in place for an empty list,
      // including the first refresh after fusion is turned off.
      this.labelDes.getComponent(cc.Label).string='';
      return withTrainingLevel(()=>render.apply(this,arguments));
    };
  }
  function applyWorld(){
    const entity=req('UserModel').UserModel.entity;
    if(!fusion||!entity||Number(entity.battleID)!==Number(S.roleID))return;
    const active=S.localModules?.innerFusion?projection:null;
    fusion.apply(entity,active);
    const warning=active?.suppressed?[projectionOwner,active.skillId,active.total,active.limit].join('/'):null;
    if(warning&&lastWarning!==warning){
      lastWarning=warning;
      req('Alert').default.show('当前内功异常：融合总分 '+active.total+' 超过上限 '+active.limit+'，全部词条失效，请到武学页调整内功融合词条。');
    }else if(!warning)lastWarning=null;
  }
  S.setFusionProjection=function(data,reset=false){
    if(!Object.hasOwn(data,'innerFusion'))return;
    const revision=data.localRevision??data.revision;
    const owner=[S.sessionID,S.roleID,S.lifeEpoch].join('/');
    if(!Number.isSafeInteger(revision)||(!reset&&owner!==projectionOwner)||
      (owner===projectionOwner&&revision<projectionRevision))return;
    projectionOwner=owner;
    projectionRevision=revision??-1;projection=data.innerFusion;
    if(!reset)applyWorld();
  };
  S.applyFusionToWorld=applyWorld;
  S.applyMartialModules=function(modules){
    if(typeof modules?.graspModification!=='boolean'||typeof modules?.innerFusion!=='boolean'||
      !Number.isSafeInteger(modules.revision)||modules.revision<0)
      throw Error('服务端未返回武学模块状态，请检查配套服务端');
    if(modules.revision<S.localModules?.revision)return false;
    if(engineMode!==undefined&&engineMode!==modules.graspModification){
      S.closeFusionEditor();S.ready=false;S.conflict=true;
      S.resetSessionNetwork();location.reload();return false;
    }
    if(engineMode===undefined){
      if(modules.graspModification){
        installFiveSchoolGrasp({req,S});
        S.shengyuanArtifacts=globalThis.MapleShengyuanArtifacts.install(req,globalThis.MapleRuleComposition);
        globalThis.MapleRuleComposition.installCombat(req);
      }else{
        S.shengyuanArtifacts=globalThis.MapleShengyuanArtifacts.install(req);
      }
      // Match battle-runtime: fusion scopes the complete native/grasp action.
      fusion=S.installInnerFusionCombat(req);
      engineMode=modules.graspModification;
    }
    const previous=S.localModules;
    S.localModules=modules;
    if(previous?.innerFusion!==modules.innerFusion){
      projection=null;projectionRevision=-1;S.onFusionPolicy();
      if(previous)applyWorld();
    }else if(previous.revision!==modules.revision)S.onFusionPolicy();
    return true;
  };
}
