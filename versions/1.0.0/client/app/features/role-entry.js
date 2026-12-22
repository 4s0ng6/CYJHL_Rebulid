// Install before the inventory, activity and other loadGame subscribers. They
// must see the first server snapshot too, while only Create plays StartActionUI.
export function installRoleEntry({req,S}) {
  const login=req('LoginModel').loginModel,base=req('RoleBaseInfo').RoleBaseInfo;
  const load=login.loadGame,create=login.createRole;
  const guide=req('GuideMgr').GuideMgr,enter=guide.enterFirstGuide;
  const storage=req('LocalStorageMgr').LocalStorageMgr;
  const completed=new Set();
  let creation;
  login.createRole=function(data){
    if(data?.eRet!==1)return create.apply(this,arguments);
    if(!S.creationPending||!S.sessionID||Number(data.roleID)!==Number(S.roleID)||
       Number(data.serverID??1)!==Number(S.sessionServerID))return;
    creation=data;
    try{return this.loadGame(data);}finally{creation=undefined;}
  };
  login.loadGame=function(data){
    const creating=creation===data;
    if(creating){
      // Account changes can leave idleData and the last map in singleton models.
      this.idleData=null;
      S.spawnData=data.map;
      storage.setItem('_GS'+base.roleID,JSON.stringify(data.map));
    }
    const result=(creating?create:load).apply(this,arguments);
    S.creationPending=false;
    base.fightTaskObj={};
    for(const [id,won] of Object.entries(data.ordinaryTaskWins||{}))
      if(won===true&&/^[1-9]\d*$/.test(id))base.fightTaskObj[id]=true;
    completed.clear();
    for(const id of data.completedNoviceIDs||[])completed.add(Number(id));
    guide.closeGuideState=Object.hasOwn(data,'closeGuide');
    guide.setGuideData([0,0]);
    if(creating)storage.removeItem('suicided'+base.roleID);
    return result;
  };

  // The first two guides run in descending numeric order (101080 → 100010).
  // Keep the original start condition and use membership, never a high-water mark.
  guide.enterFirstGuide=function(id,start){
    if(!completed.has(Number(id)))return enter.call(this,id,start);
  };
  const panel=req('BeginGuideUI').BeginGuideUI.prototype,click=panel.onClickHand;
  const setData=panel.setGuidData;
  function learned(slot){
    const id=req('CFMgr').getItem(1003,'master')['Skill'+slot]?.[0];
    return id&&req('SkillTable').SkillTable.getSkillLevel(id)>0;
  }
  panel.setGuidData=function(row){
    if(row.id!==100010)return setData.apply(this,arguments);
    // Replaying a learned skill's button starts paid training. Omit its
    // selection, button and alert together, keeping each remaining caption.
    const way=[],interval=[];
    let skip=false;
    row.way.split('|').forEach((step,index)=>{
      const [type,page,slot]=step.split(',');
      if(type==='3'&&page==='ConsultUI')skip=learned(slot);
      if(!skip){way.push(step);interval.push(row.interval[index]);}
    });
    return setData.call(this,{...row,way:way.join('|'),interval});
  };
  panel.onClickHand=function(){
    const step=this.controlAy[this.index];
    if(!step||this.lockT>0)return;
    if(step[1]==='npc'&&(!this.target||!cc.isValid(this.target,true)))return;
    if(this.guideID!==101080)return click.apply(this,arguments);
    const touch=guide.getGuidePage('scenecontent');
    if(!touch||Number(req('GSceneMgr').GSceneMgr.curSceneID)!==1004)return;
    // The door prompt stores world pixels. TouchHelper expects a grid cell
    // and rejects movement while the final guide step still owns the input.
    const cell=req('MapUtils').MapUtils.gameCoor2Grid(Number(step[1]),Number(step[2]));
    this.nextGuide();
    touch.movePlayer(cell);
  };
  const messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  // Native UserModel updates the entity alone. SaveDataMgr and world
  // snapshots read the base model when rebuilding the player.
  messages.on(H.ATTR_CHANGE,(_,changes)=>{
    if(Number.isFinite(changes?.evil))base.evilness=changes.evil;
  },S);
  messages.on(H.OPEN_NOVICE,(_,reply)=>{
    if(reply?.eRet===1&&Number.isSafeInteger(reply.noviceID))completed.add(reply.noviceID);
  },S);
  const started=id=>Object.hasOwn(base.finishTaskObj,id)||Object.hasOwn(base.requireTaskObj||{},id);
  function pending(id){
    if(!Object.hasOwn(base.finishTaskObj,id)||completed.has(id))return false;
    if(id===101080)return !started(100010);
    if(id===100010)return !started(100060);
    return true;
  }
  const lessonsDone=()=>learned(4)&&learned(5);
  const enabled=()=>!guide.closeGuideState&&!req('RoleOtherInfo').RoleOtherInfo.reBirthTime;
  const gotoMap=login.gotoMap;
  login.gotoMap=function(id,pos){
    // The task commits immediately, but the scene is saved periodically.
    // A disconnect between those writes otherwise restores an empty mask
    // inside the house, where the teacher does not exist.
    if(Number(id)===1004&&enabled()&&pending(100010)&&!lessonsDone()){
      const [map,x,y]=req('CFMgr').getItem(100010,'newguide').point;
      return gotoMap.call(this,map,cc.v3(x,y));
    }
    return gotoMap.call(this,id,pos);
  };
  guide.judgeGuideState=function(){
    if(!enabled())return false;
    const key='&*%guide*&'+base.roleID,id=Number(storage.getItem(key));
    const scene=req('GSceneMgr').GSceneMgr;
    // Local storage can outlive the role's task progress. Use the server's
    // task state on a new device and after an interrupted guide.
    for(const taskID of new Set([id,101080,100010])){
      if(!taskID||!pending(taskID))continue;
      // The last lesson and the guide acknowledgement are separate requests.
      if(taskID===100010&&lessonsDone()){
        this.reqCurrentGuideId(taskID);
        return false;
      }
      const row=req('CFMgr').getItem(taskID,'newguide');
      if(!row||row.point.length&&Number(row.point[0])!==Number(scene.curSceneID))continue;
      const [,target,npc]=row.way.split('|')[0].split(',');
      if(target==='npc'&&!scene.scene?.getNpcById(npc))continue;
      this.enterFirstGuide(taskID,0);
      return this.checkGuidingState();
    }
    if(id)storage.removeItem(key);
    return false;
  };
}
