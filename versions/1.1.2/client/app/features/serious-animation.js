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
