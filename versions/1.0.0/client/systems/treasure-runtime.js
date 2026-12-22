(function(factory){if(typeof module==='object')module.exports=factory;else window.LocalGame.installTreasures=()=>factory(window.__require);})(function(req){
  const cf=req('CFMgr');if(cf.localExternalTreasureRules)return;cf.localExternalTreasureRules=true;
  let items;const table=cf.getTable,getItem=cf.getItem;
  function populate(){items=table.call(cf,'item');const treasures=table.call(cf,'rogue_item');if(!items?.[4001]||!treasures)return;
    items[9300001]={...items[4001],ID:9300001,Name:'localResourcePsych'};
    for(const [id,t]of Object.entries(treasures)){const uid=9100000+Number(id);if(items[uid])continue;items[uid]={...items[4008],ID:uid,Name:t.name,Description:t.description,Type:2,Effect:0,save:0,remain:1,quality:t.rare,icon_item:items[4001].icon_item,BuyPrice:0,Price:0,rogueTreasureID:Number(id)};}
  }
  cf.getTable=function(name){if(name==='item')populate();return table.apply(this,arguments);};
  cf.getItem=function(id,name){if(name==='item'&&Number(id)>=9100000)populate();return getItem.apply(this,arguments);};populate();
  const entity=req('BattleEntity').prototype,current=entity.getCurrentUltimateSkills;
  entity.getCurrentUltimateSkills=function(){return [...new Set([...current.apply(this,arguments),...(this.localExternalTreasureSkills||[])])];};
  function apply(entity,treasure){utils.addRogueItem(entity,{treasure,career:0});entity.localExternalTreasureSkills=(entity.rogueSkills||[]).filter(id=>{const type=cf.getItem(id,'skill')?.Type1;return type>=5&&type!==6;});}
  const utils=req('MadUtils'),create=utils.createPlayerBattleEntity;
  if(!create.externalTreasurePatched){const wrapped=function(data){const e=create.call(this,data);if(data.externalTreasures&&Object.keys(data.externalTreasures).length)apply(e,data.externalTreasures);return e;};wrapped.externalTreasurePatched=true;utils.createPlayerBattleEntity=wrapped;}
  if(typeof window!=='undefined'){
    const user=req('UserModel').UserModel,setup=user.setupEntity;
    if(!setup.externalTreasurePatched){const wrapped=function(){const result=setup.apply(this,arguments),base=req('RoleBaseInfo').RoleBaseInfo,treasure={};populate();for(const [id,item]of Object.entries(base._itemObj||{})){const t=items?.[id]?.rogueTreasureID;if(t&&item.numbers>0)treasure[t]=item.numbers;}if(this.entity&&!this.entity.localExternalTreasureApplied&&Object.keys(treasure).length){this.entity.localExternalTreasureApplied=true;apply(this.entity,treasure);}return result;};wrapped.externalTreasurePatched=true;user.setupEntity=wrapped;}
  }
  return items;
});
