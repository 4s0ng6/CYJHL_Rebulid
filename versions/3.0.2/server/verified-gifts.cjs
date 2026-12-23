const {isDeepStrictEqual}=require('node:util');
const {item:items,drop:drops}=require('./config/tables.json');
const raw=require('./config/battle-config.json').tables;
const texts=require('./config/skills-extra.json').text;
const {contracts,signInEvidence}=require('./verified-gift-contracts.cjs');
const byID=new Map(contracts.map(row=>[row.id,row]));
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const matches=(item,expected)=>record(item)&&Object.entries(expected).every(([key,value])=>Object.hasOwn(item,key)&&isDeepStrictEqual(item[key],value));
function contract(id,source={items,rawItems:raw.item,texts,drops,rawDrops:raw.drop,signIn:raw.SignIn}){
  const row=byID.get(id);if(!row)return null;
  const changed=()=>{throw Error('该礼包的原版内容与已核实别名契约不一致，请核对配套内容');};
  if(!matches(source.items?.[id],row.source)||!matches(source.rawItems?.[id],row.source)||
    source.texts?.[row.source.Name]!==row.name||source.texts?.[row.source.Description]!==row.description||
    !record(source.drops)||!record(source.rawDrops)||
    Object.hasOwn(source.drops,row.source.Data1)||Object.hasOwn(source.rawDrops,row.source.Data1))changed();
  for(const reward of row.rewards){
    if(!Number.isSafeInteger(reward.id)||reward.id<=0||reward.id===id||!Number.isSafeInteger(reward.quantity)||reward.quantity<=0||
      reward.target.ID!==reward.id||reward.target.Type!==2||reward.target.EquipType!==0||
      !matches(source.items?.[reward.id],reward.target)||!matches(source.rawItems?.[reward.id],reward.target)||
      source.texts?.[reward.target.Name]!==reward.name||source.texts?.[reward.target.Description]!==reward.description)changed();
    // A new item with either the canonical name or the literal reviewed alias
    // makes the old mapping ambiguous. Never infer its identity at runtime.
    for(const table of [source.items,source.rawItems]){
      const named=Object.values(table).filter(item=>[reward.name,reward.alias].includes(source.texts?.[item?.Name]));
      if(named.length!==1||named[0].ID!==reward.id)changed();
    }
    if(reward.id===4584&&(!matches(source.signIn?.[signInEvidence.row.id],signInEvidence.row)||
      Object.entries(signInEvidence.texts).some(([key,value])=>source.texts?.[key]!==value)))changed();
  }
  return row;
}
module.exports=require('./fixed-gift-transaction.cjs').createService({contracts,contract});
