// Reuse both of the crystal's original prefabs, with this run's equipment
// instance IDs and silver. The ordinary rogue upgrade singleton owns neither.
export function createEndlessForge(req,p,root,upgradePrefab,selectPrefab) {
  const base=req('UIComponent').UIComponent.prototype;
  const popups=req('PopUpMgr').PopUpMgr;
  const run=p.state.run, items=run.equipment;
  let gear=items.find(item=>item.equipmentID===p.forgeEquipmentID) ||
    items.find(item=>item.equipped && item.slot===1) || items[0];
  let picker;
  const node=cc.instantiate(upgradePrefab), view=node.getComponent('RogueUpgradeUI');
  function closePicker() {
    if (!picker) return false;
    popups.removePopUp(picker);
    picker=null;
    return true;
  }
  view.prefabName=null;
  view.addEventListeners=view.removeEventListeners=()=>{};
  view.onDestroy=function() {
    base.onDestroy.call(this);
    this.attrNode.destroy();
  };
  view.onClickBack=p.back;
  view.refresh=function() {
    this.attrLayout.destroyAllChildren();
    this.choose.string=gear?.name || '暂无装备';
    this.preview.string=gear ? gear.name.replace(/\+\d+$/,'')+'+'+(gear.level+1) : '';
    this.num.string='银两　'+run.silver+' / '+(gear?.cost ?? '—');
    this.btnUpgrade.getComponent(cc.Button).interactable=!!gear && gear.cost!==null && run.silver>=gear.cost;
    for (const attr of gear?.attributes || []) {
      const row=cc.instantiate(this.attrNode);
      row.getChildByName('attr1').getComponent(cc.Label).string=attr.name+'　'+attr.value;
      row.getChildByName('attr2').getComponent(cc.Label).string=attr.name+'　'+(attr.next ?? attr.value);
      this.attrLayout.addChild(row);
    }
  };
  view.onClickUpgrade=()=>{ if (gear) p.act('enhance',{equipmentID:gear.equipmentID}); };
  view.onClickChoose=function() {
    if (picker || !items.length) return;
    picker=cc.instantiate(selectPrefab);
    const list=picker.getComponent('RogueSelectUI');
    list.prefabName=null;
    list.loadItems=function() {
      for (const item of items) {
        const row=cc.instantiate(this.item);
        row.getChildByName('name').getComponent(cc.Label).string=item.name;
        this.addButtonListen(row,this,()=>{
          gear=item;
          p.forgeEquipmentID=item.equipmentID;
          closePicker();
          view.refresh();
        });
        this.content.addChild(row);
      }
    };
    popups.addPopUp(picker,root,1,true,null,()=>{ picker=null; });
  };
  node.addComponent(cc.BlockInputEvents);
  root.addChild(node);
  return {closeDialog:closePicker};
}
