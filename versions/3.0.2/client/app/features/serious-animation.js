// Native serious-mode preload, attack assembly and opponent hit assembly each
// enumerate the equipped MainSkill's map. Fused moves live on the battle actor.
function installFusionAnimations(req) {
  const config = req('CFMgr');
  const serious = req('SBattleResLoader').SBattleResLoader.prototype;
  const stick = req('AncBattleResLoader').AncBattleResLoader.prototype;
  const assembler = req('BattleSkAssembler').BattleSkAssembler.prototype;

  function withFusionMoves(original) {
    return function(artId, actor) {
      const fusion = config.localInnerFusion, state = fusion?.active(actor);
      if (!state?.extra.length || artId !== state.skillId) return original.apply(this, arguments);
      const art = actor.getSkill(artId), nativeMoves = art.ultimateSkills;
      const moves = new Map(nativeMoves);
      for (const trait of state.extra) {
        for (const id of fusion.traits[trait]?.skills || []) {
          if (actor.ultimateSkills.includes(id) || actor.fistUltimateSkills.includes(id))
            moves.set(id, actor.getSkill(id));
        }
      }
      // These three native readers are synchronous. Keep the combat skill map
      // intact outside the read, even if a resource or assembly step throws.
      art.ultimateSkills = moves;
      try { return original.apply(this, arguments); }
      finally { art.ultimateSkills = nativeMoves; }
    };
  }
  serious.findRes4Ult = withFusionMoves(serious.findRes4Ult);
  const enhancedCopy = actor => config.localInnerFusion?.active(actor)?.traitIds.includes('1302:3');
  const setupMoves = withFusionMoves(assembler.setupUAtk);
  assembler.setupUAtk = function(id, source, copyableOnly) {
    return setupMoves.call(this, id, source, copyableOnly && !enhancedCopy(this.entity));
  };
  // Hit tracks live on the receiver's skeleton. During this synchronous pass
  // the opposing actor, not the receiver, is the one who can copy the move.
  const hitAttacker = new WeakMap();
  const setupHits = assembler.setupHitJson;
  assembler.setupHitJson = function(hitData, attacker) {
    const previous = hitAttacker.get(this);
    hitAttacker.set(this, attacker);
    try { return setupHits.apply(this, arguments); }
    finally { if (previous) hitAttacker.set(this, previous); else hitAttacker.delete(this); }
  };
  const findHits = withFusionMoves(assembler.findHitAnimNames4UltSkOfSkill);
  assembler.findHitAnimNames4UltSkOfSkill = function(id, source, hits, copyableOnly) {
    return findHits.call(this, id, source, hits, copyableOnly && !enhancedCopy(hitAttacker.get(this)));
  };

  function includeFusionStates(loader, visit) {
    const find = loader.findRes4Entity;
    loader.findRes4Entity = function(actor) {
      const result = find.apply(this, arguments);
      const fusion = config.localInnerFusion, state = fusion?.active(actor);
      if (state?.extra.length) {
        const buffs = new Set(state.extra.flatMap(id => fusion.traits[id]?.buffs || []));
        // Native companion states can have their own visible effect.
        for (const id of buffs) {
          visit.call(this, id, actor);
          for (const child of config.getItem(id, 'buff').withbuff) buffs.add(child);
        }
      }
      return result;
    };
  }
  includeFusionStates(serious, serious.findStEfResRogueBuff);
  includeFusionStates(stick, stick.findStateResRogueBuff);
}

// The native loader validates the entire match at once. Its NPC head check
// only tests the texture, while the renderer also needs a matching atlas.
function installDemonLordAnimation(req, loader) {
  const npc = req('NpcResMgr').NpcResMgr.prototype;
  const find = loader.findRes4Entity, init = npc.init, load = loader.loadBattleRes;
  const isLord = entity => entity?.npcID === 17416;
  const useCommon = (bundle, path) => !bundle.getInfoWithPath(path + '_atlas') &&
    bundle.getInfoWithPath('npcs/common') && bundle.getInfoWithPath('npcs/common_atlas');

  loader.findRes4Entity = function(entity) {
    const result = find.apply(this, arguments);
    if (isLord(entity)) {
      const path = 'npcs/' + req('CFMgr').getItem(entity.npcID, 'npc').head;
      if (this.resDic[path] && useCommon(this.sBundle, path)) {
        for (const suffix of ['', '_atlas']) {
          this.resDic['npcs/common' + suffix] = this.resDic[path + suffix];
          delete this.resDic[path + suffix];
        }
      }
    }
    return result;
  };
  npc.init = function(entity) {
    const result = init.apply(this, arguments);
    if (isLord(entity) && useCommon(this.bundle, 'npcs/' + this.modelID)) this.modelID = 'common';
    return result;
  };
  // Retry a transient bundle error before native static fallback. Missing
  // mandatory assets are rejected without an error and must stay rejected.
  loader.loadBattleRes = function(player, opponent) {
    const pending = load.apply(this, arguments);
    if (!isLord(opponent)) return pending;
    return pending.catch(error => {
      if (!error || Object.keys(this.resDic).length) throw error;
      return load.apply(this, arguments);
    });
  };
}

export function installSeriousAnimation({req}){
 const Loader=req('SBattleResLoader').SBattleResLoader.prototype;
 if(Loader.localWeaponAppearanceFallback)return;
 installFusionAnimations(req);
 installDemonLordAnimation(req,Loader);
 const find=Loader.findRes4Entity,Res=req('AResMgrBase').AResMgrBase.prototype,get=Res.getWeaponID;
 const basic=req('MadUtilsTS').MadUtilsTS.getBasicWeapon;
 const complete=(bundle,id)=>!!id&&!!bundle.getInfoWithPath('weapons/wuqi_'+id)&&!!bundle.getInfoWithPath('weapons/wuqi_'+id+'_atlas');
 Loader.findRes4Entity=function(entity){
  const result=find.apply(this,arguments),bundle=this.sBundle;
  // The native renderer already falls back to its basic weapon when a custom
  // texture was not loaded. Its loader previously rejected the entire battle
  // first, because it unconditionally requested the absent custom appearance.
  for(const key of Object.keys(this.resDic)){
   const match=/^weapons\/wuqi_(.+?)(?:_atlas)?$/.exec(key);
   if(match&&!complete(bundle,match[1]))delete this.resDic[key];
  }
  return result;
 };
 Res.getWeaponID=function(type){
  const id=get.apply(this,arguments);
  if(!id||complete(this.bundle,id))return id;
  const fallback=basic(type);return complete(this.bundle,fallback)?fallback:0;
 };
 Loader.localWeaponAppearanceFallback=true;
}
