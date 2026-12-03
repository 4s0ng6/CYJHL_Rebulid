// Render the original inn/table/guest prefabs from the server-owned timeline.
// Native walking callbacks may still arrive after a scene switch; they never
// create or finish a second meal when autoDining is enabled.
const installed=new WeakSet();
export function installInnDining({req,S,rpc}){
  const scene=req('InnScene').default.prototype,model=req('InnManageModel').InnManageModel;
  if(installed.has(scene))return;installed.add(scene);
  const Table=req('InnTable').InnTable,Guest=req('InnGuest').InnGuest;
  let current=null;
  const enabled=()=>S.innCapabilities?.autoDining===true;
  const taskKey=data=>data?.state===1?`${data.tableTaskInfo.beginTime}:${data.tableTaskInfo.dishList.join(',')}`:null;
  function apply(owner,data){
    const previous=new Map(Object.entries(owner.tables).map(([id,node])=>[id,taskKey(node.getComponent(Table).data)]));
    model.tablesData=data.tableList;model.dishBag=data.dishBag;model.guestNum=data.gn;
    model.finishTableIdxArr=[];
    model.sss=[];
    for(const id of Object.keys(owner.tables)){
      model.tablesData[id] ||= {state:-1,tableTaskInfo:{}};
      model.sss[Number(id)-1]=model.tablesData[id].state===1;
    }
    model.hotVal=data.hotVal;model.maxHot=data.mhv;
    model.openTime=[data.tableStartTime,data.tableEndTime];owner.t=[...model.openTime];
    for(const [id,node]of Object.entries(owner.tables)){
      const table=node.getComponent(Table),next=model.tablesData[id],key=taskKey(next);
      if(previous.get(id)!==key){
        const guest=owner.guests[table.guestId];
        if(guest)owner.guestOut(guest);
        table.setFree();table.guestId=0;
        if(key)table.guestId=owner.createEatingPlayers(Number(id)).getComponent(Guest).sceneID;
      }
      table.updateTable(next);
    }
    model.updateMainMenu();
  }
  function synchronize(owner){
    if(owner.localDiningPending||!S.ready||S.contentBlocked)return;
    owner.localDiningPending=true;
    const generation=S.sessionGeneration;
    rpc('getInnDining',{}, {background:true}).then(data=>{
      if(current===owner&&!owner.localDiningClosed&&generation===S.sessionGeneration)apply(owner,data);
    }).catch(error=>{
      owner.localDiningWait=10;
      console.warn('客栈状态同步暂未完成：'+error.message);
    }).finally(()=>{owner.localDiningPending=false;});
  }
  const load=scene.onLoad,destroy=scene.onDestroy,update=scene.update,quit=scene.onQuitEvent,clean=scene.checkClean;
  scene.onLoad=function(){
    if(enabled()){model.saveData={};current=this;this.localDiningClosed=false;this.localDiningWait=0;}
    return load.apply(this,arguments);
  };
  scene.onDestroy=function(){this.localDiningClosed=true;if(current===this)current=null;return destroy.apply(this,arguments);};
  scene.onQuitEvent=function(){if(enabled()){model.saveData={};return;}return quit.apply(this,arguments);};
  scene.checkClean=function(){if(!enabled())return clean.apply(this,arguments);};
  scene.update=function(dt){
    if(!enabled())return update.apply(this,arguments);
    for(const node of Object.values(this.tables))node.getComponent(Table).sceneCall();
    model.finishTableIdxArr=[];
    this.localDiningWait-=dt;
    if(this.localDiningWait<=0){this.localDiningWait=2;synchronize(this);}
  };
  for(const name of ['reqStartEat','reqEndEat']){
    const original=model[name];model[name]=function(){
      if(!enabled())return original.apply(this,arguments);
      model.finishTableIdxArr=[];
      if(current)current.localDiningWait=0;
    };
  }
}
