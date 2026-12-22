// CopyFightModel receives the roster and subsequent confirmations on the
// socket. Both confirmations and cancellation can precede the prefab load.
export function installGroupReady({req,S,rpc}){
  const team=req('CopyTeamModel').CopyTeamModel, fight=req('CopyFightModel').CopyFightModel;
  const messages=req('MessageCenter').MessageCenter, events=req('EvName').EvName;
  const popups=req('PopUpMgr').PopUpMgr;
  let invitation=null;
  const current=entry=>invitation===entry&&team.challengeBossID===entry.npcID;
  const valid=entry=>entry?.ui&&cc.isValid(entry.ui.node,true);
  function close(){
    const entry=invitation;
    invitation=null;
    if(valid(entry))popups.removePopUp(entry.ui.node);
  }
  function render(entry){
    if(valid(entry)&&entry.initialized)
      entry.ui.onBossReadyCallBack(null,entry.ready);
  }
  function updateTime(entry){
    if(!valid(entry))return;
    const ui=entry.ui,remaining=Math.max(0,(entry.end-performance.now())/1000);
    ui.countNum=Math.max(0,team.challengeTime-remaining);
    ui.loadBar.progress=ui.countNum/team.challengeTime;
    ui.timeText.string=entry.label+Math.ceil(remaining);
    if(!remaining){
      ui.frame1_b1.active=false;
      ui.frame1_b2.active=false;
    }
  }
  const confirmed=rows=>(rows||[]).filter(row=>Number(row.Ready)===1);
  messages.on(events.BOSS_READY_FIGHT_EVENT,(_,rows)=>{
    if(invitation)invitation.ready=confirmed(rows);
  },S);
  // The original component closes itself on this event.
  messages.on(events.BOSS_READY_FINISH_EVENT,()=>{invitation=null;},S);
  messages.on('localGroupBattleStart',close,S);
  fight.openBossReadyUI=function(rows){
    if(invitation&&current(invitation)){
      invitation.ready=confirmed(rows);
      render(invitation);
      return;
    }
    close();
    const entry=invitation={npcID:team.challengeBossID,ready:confirmed(rows),label:req('LangMgr').getText(4286),
      end:performance.now()+team.challengeTime*1000};
    rpc('localGroupPreparation',{npcID:entry.npcID},{background:true}).then(data=>{
      if(!current(entry))return;
      if(!data.remainingMs)return close();
      entry.end=Math.min(entry.end,performance.now()+data.remainingMs);
      updateTime(entry);
    }).catch(()=>{}); // Native reason 3 is still authoritative on timeout.
    req('BundleMgr').default.prefabs.load('fuben/ready',cc.Prefab,(error,prefab)=>{
      if(!current(entry))return;
      if(error||!prefab){
        close();
        req('Alert').default.show('首领准备界面加载失败，请重新发起挑战');
        return;
      }
      if(performance.now()>=entry.end)return close();
      const node=cc.instantiate(prefab);
      popups.addPopUp(node,req('LayerMgr').LayerMgr.topLayer);
      const ui=entry.ui=node.addComponent('BossFightReadyUI');
      // An inactive tab can miss updates. Use the same deadline after it
      // resumes, and leave cancellation and battle start to the server.
      ui.update=()=>{if(current(entry))updateTime(entry);};
      // setBasUI applies a partial list by index and hides the local buttons
      // for every listed ID. Build its complete map first, then update by ID.
      ui.setPlayerData([]);
      const initialize=ui.setBasUI;
      ui.setBasUI=function(){
        if(!current(entry))return;
        initialize.call(this);
        entry.initialized=true;
        render(entry);
        updateTime(entry);
      };
    });
  };
}
