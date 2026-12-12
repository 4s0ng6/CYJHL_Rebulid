// InventoryModel.useItemFunc / genGuDan; BatchUsedUI permits all held pills.
// Item Effect 34 Data1 is duration in seconds, consumed only by practice/sitting.
const T=require('./config/tables.json'),inventory=require('./gameplay-inventory.cjs');
function createService({clock=()=>Date.now()}={}) {
  function rpc(method,p) {
    if(method!=='useItem')return null;
    const id=Number(p.itemID),item=T.item[id];
    if(item?.Type!==2||item.Effect!==34)return null;
    const integer=value=>['number','string'].includes(typeof value)&&/^[1-9]\d*$/.test(String(value))&&Number.isSafeInteger(Number(value));
    if(!integer(p.itemID)||!integer(p.itemNum)||!Number.isSafeInteger(item.Data1)||item.Data1<=0)return {eRet:2};
    const n=Number(p.itemNum),seconds=item.Data1*n,store=require('./store.cjs');
    if(!Number.isSafeInteger(seconds)||inventory.count(store.get(),id)<n)return {eRet:2};
    try {
      const timestamp=clock();let genGuDan,localTrainingState;
      store.update(role=>{
        if(inventory.count(role,id)<n)throw Error('道具数量不足');
        genGuDan=require('./training-rules.cjs').addGengu(role,seconds,timestamp);
        inventory.change(role,id,-n);
        localTrainingState=require('./training-rules.cjs').clientState(role,timestamp);
      });
      return {eRet:1,itemID:id,itemNum:n,genGuDan,localTrainingState};
    } catch(error) {return {eRet:0,localUnsupported:true,message:error.message};}
  }
  return {rpc};
}
module.exports={createService,...createService()};
