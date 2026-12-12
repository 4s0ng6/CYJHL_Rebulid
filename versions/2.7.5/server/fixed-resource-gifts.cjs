const {isDeepStrictEqual}=require('node:util');
const {item:items,drop:drops}=require('./config/tables.json');
const raw=require('./config/battle-config.json').tables;
const texts=require('./config/skills-extra.json').text;
const contracts=require('./fixed-resource-gift-contracts.cjs');
const byID=new Map(contracts.map(row=>[row.id,row]));
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const matches=(item,expected)=>record(item)&&Object.entries(expected).every(([field,value])=>Object.hasOwn(item,field)&&isDeepStrictEqual(item[field],value));

function contract(id,source={items,rawItems:raw.item,texts,drops,rawDrops:raw.drop}){
  const row=byID.get(id);if(!row)return null;
  const changed=()=>{throw Error('该礼包的原版内容与固定奖励契约不一致，请核对配套内容');};
  if(!matches(source.items?.[id],row.source)||!matches(source.rawItems?.[id],row.source)||
    source.texts?.[row.source.Name]!==row.name||source.texts?.[row.source.Description]!==row.description||
    !record(source.drops)||!record(source.rawDrops)||
    Object.hasOwn(source.drops,row.source.Data1)||Object.hasOwn(source.rawDrops,row.source.Data1))changed();
  const rewardNames=new Set(row.rewards.map(reward=>reward.name));
  const identities=[source.items,source.rawItems].map(table=>{
    const found=new Map();
    for(const item of Object.values(table)){
      const name=source.texts?.[item?.Name];
      if(rewardNames.has(name))found.set(name,found.has(name)?null:item.ID);
    }
    return found;
  });
  for(const reward of row.rewards){
    if(!Number.isSafeInteger(reward.id)||reward.id<=0||reward.id===id||
      !Number.isSafeInteger(reward.quantity)||reward.quantity<=0||reward.target.ID!==reward.id||
      reward.target.Type===1||reward.target.EquipType!==0||
      !matches(source.items?.[reward.id],reward.target)||!matches(source.rawItems?.[reward.id],reward.target)||
      source.texts?.[reward.target.Name]!==reward.name||source.texts?.[reward.target.Description]!==reward.description||
      identities.some(found=>found.get(reward.name)!==reward.id))changed();
  }
  return row;
}

module.exports=require('./fixed-gift-transaction.cjs').createService({contracts,contract});
