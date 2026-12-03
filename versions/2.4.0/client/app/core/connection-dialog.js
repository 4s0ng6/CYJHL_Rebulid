// NetFail is a retained singleton. The native popup manager otherwise appends
// another blocking overlay in front of it when concurrent failures repeat.
const installed=new WeakSet();
export function installConnectionDialogs(req){
  const manager=req('PopUpMgr').PopUpMgr;
  if(installed.has(manager)||typeof manager.addPopUp!=='function')return;
  installed.add(manager);
  const add=manager.addPopUp;
  manager.addPopUp=function(node,parent,...args){
    const panel=node?.getComponent?.('NetFail');
    if(!panel)return add.call(this,node,parent,...args);
    // Detaching invokes NetFail.onDisable and clears callback. Preserve the
    // newest transport callback, not a stale retry from an earlier request.
    const callback=panel.callback;
    while(this.popUps.some(entry=>entry[0]===node))this.removePopUp(node,false);
    if(node.parent)node.removeFromParent(false);
    const result=add.call(this,node,parent,...args);
    node.active=true;
    node.setSiblingIndex(node.parent.childrenCount-1);
    panel.callback=callback;
    return result;
  };
}
