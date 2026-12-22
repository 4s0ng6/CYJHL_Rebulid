(function () {
  function install(req) {
    const equipment=req('Equipment').prototype,entity=req('BattleEntity').prototype;
    if(equipment.localEquipmentIsolation)return;
    equipment.localEquipmentIsolation=true;
    const cf=req('CFMgr'),getItem=cf.getItem;
    const rules=typeof module==='object'&&module.exports?require('../rules/compatibility.js'):globalThis.MapleCompatibility;
    cf.getItem=function(id,table){
      const value=getItem.apply(this,arguments);
      if(Number(id)!==rules.legacyWeaponSkin)return value;
      if(table==='weaponskin'&&!value)return getItem.call(this,rules.basicWeaponSkin,table);
      if(typeof window!=='undefined'&&table==='item'&&value?.weaponFightSkin){
        const bundle=cc.assetManager.getBundle('singlebattle');
        if(bundle&&!bundle.getInfoWithPath('weapons/wuqi_'+value.weaponFightSkin))
          return {...value,weaponFightSkin:req('MadUtilsTS').MadUtilsTS.getBasicWeapon(value.WeaponType)};
      }
      return value;
    };
    if(typeof window!=='undefined'){
      const loader=req('SBattleResLoader').SBattleResLoader.prototype,find=loader.findRes4Entity;
      loader.findRes4Entity=function(entity){const weapon=entity.getEquipment(1),id=weapon&&(weapon.parentID||weapon.data.itemID),item=id&&cf.getItem(id,'item'),original=item?.weaponFightSkin;const missing=item&&original&&!this.sBundle.getInfoWithPath('weapons/wuqi_'+original);if(missing)item.weaponFightSkin=req('MadUtilsTS').MadUtilsTS.getBasicWeapon(item.WeaponType);try{return find.call(this,entity);}finally{if(missing)item.weaponFightSkin=original;}};
    }
    const arm=equipment.arm,disarm=equipment.disarm,putOn=entity.putOnEquipment;
    equipment.arm=function(owner) {
      if(this.localEquipmentOwner===owner)return;
      if(this.localEquipmentOwner)this.disarm(this.localEquipmentOwner);
      arm.call(this,owner);this.localEquipmentOwner=owner;
    };
    equipment.disarm=function(owner) {
      if(this.localEquipmentOwner!==owner)return;
      disarm.call(this,owner);this.bonuses=[];this.randBonuses={};this.states=[];this.localEquipmentOwner=null;
    };
    entity.putOnEquipment=function(item,slot) {
      const previous=this.getEquipment(slot);
      if(previous===item)return;
      if(previous)this.putOffEquipment(slot);
      return putOn.call(this,item,slot);
    };
    const utils=req('MadUtils'),create=utils.createPlayerBattleEntity;
    utils.createPlayerBattleEntity=function(data) {
      const result=create.call(this,data);
      const vitals=[result.hp.remaining,result.hp.limit,result.mp.remaining];
      // Knacks are attached after the main skills are selected in the original
      // factory. Enable them now so a fresh battle agrees with a weapon switch.
      for(const key of ['_attackSkillEquipped','_qingongSkillID','_neigongSkillID'])
        if(result[key])result.restMainSkill(key,result[key]);
      // Temporarily removing the main skill's bonuses clamps HpAttr.limit.
      // Restore the supplied vitals once bonuses are active, keeping injuries.
      result.hp.limit=vitals[1];result.hp.remaining=vitals[0];result.mp.remaining=vitals[2];
      result.localFullBattleVitals=!!data.fullBattleVitals;
      if(data.auto!==undefined)result.auto=!!data.auto;
      return result;
    };
    const bs=req('BattleSystem').prototype,start=bs.start;
    bs.start=function(){if(!this.localVitalsPrepared){this.localVitalsPrepared=true;const sides=[this.entityAs.length?this.entityAs:[this.entityA],this.entityBs.length?this.entityBs:[this.entityB]];for(const side of sides)if(side[0].localFullBattleVitals)for(const e of side){e.hp.init();e.mp.init();e.initialHp=e.hp.remaining;e.initialHpLimit=e.hp.limit;}}return start.apply(this,arguments);};
  }
  if(typeof module==='object'&&module.exports)module.exports=install;
  else LocalGame.installEquipmentRuntime=install;
})();

