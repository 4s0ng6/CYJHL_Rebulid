// A missing equipment appearance must not discard an otherwise complete
// serious-animation battle. Keep native skill animations and equipment data.
export function installSeriousAnimation({req}){
 const Loader=req('SBattleResLoader').SBattleResLoader.prototype;
 if(Loader.localWeaponAppearanceFallback)return;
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
