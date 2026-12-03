// Native HttpClient dispatches result.note entries synchronously before the
// result itself. Guard that notification block without swallowing the RPC reply.
const centers = new WeakMap();

export function registerBattleEnvelope({req}, kind, predicate) {
  if(typeof kind!=='string'||typeof predicate!=='function')throw Error('战斗通知过滤器无效');
  const center=req('MessageCenter').MessageCenter;
  let state=centers.get(center);
  if(!state){
    state={predicates:new Map(),dropping:false};
    centers.set(center,state);
    const dispatch=center.dispatch;
    center.dispatch=function(key,data,...rest){
      if(key==='localBattleEnvelopeStart'){
        const accepts=state.predicates.get(data?.kind);
        try{state.dropping=!accepts||accepts(data)!==true;}
        catch{state.dropping=true;}
        return;
      }
      if(key==='localBattleEnvelopeEnd'){
        state.dropping=false;
        return;
      }
      // The response must reach createRPC even if a malformed envelope omitted
      // its end marker; request ownership and rejection cleanup live there.
      if(typeof key==='string'&&key.startsWith('User.')){
        state.dropping=false;
        return dispatch.call(this,key,data,...rest);
      }
      if(state.dropping)return;
      return dispatch.call(this,key,data,...rest);
    };
  }
  state.predicates.set(kind,predicate);
}
