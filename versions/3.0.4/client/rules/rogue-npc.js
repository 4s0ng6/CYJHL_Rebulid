// Ordinary Wuliang PvE. Apply once to a fresh template before packing npcArr.
// The native battle manager consumes Defense and HardModel[1] as sent.
(function (root) {
  const attributes = {1:'HP', 2:'MP', 3:'Attack', 4:'Defense', 5:'Miss', 12:'Hit'};
  function adjust(npc, type, value) {
    // Match the wire operation order. For 16079 at level 26, 5000*(1+.57)
    // is just below 7850. Rounding the multiplier first changes npcArr[6].
    const field = attributes[type];
    if (field) npc[field] = Math.floor(npc[field] * (1 + value));
    if (type === 10) {
      // Signed percentage points in the original fdmgBonus accumulator.
      npc.HardModel[1] += value;
    }
  }
  const flatStats = {7:'Hit', 9:'Attack', 10:'Defense'};
  function applyOffhand(npc, items) {
    // A distinct second weapon in the same slot is displaced on equip.
    // Its flat effects belong after difficulty scaling, once per template.
    const main=items[npc.Weapon];
    if (main?.EquipType!==1) return;
    npc.Equip=npc.Equip.filter(id=>{
      const item=items[id];
      if (id===npc.Weapon || item?.EquipType!==main.EquipType) return true;
      for(let i=1;i<=5;i++){
        const property=item['Property'+i];
        if (!property) continue;
        const field=flatStats[property];
        if(!field)throw Error('无量副武器属性未配置 '+property);
        npc[field]+=item['Data'+i];
      }
      return false;
    });
  }
  const rule = Object.freeze({calculationVersion:'rogue-npc-v3', adjust, applyOffhand});
  if (typeof module === 'object' && module.exports) module.exports = rule;
  else root.MapleRogueNpc = rule;
})(globalThis);
