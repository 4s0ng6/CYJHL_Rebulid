// Keep the original tiled map, collision grid, camera, runner and TouchHelper.
// Interactive objects in this copy belong exclusively to the endless run.
export function installEndlessScenes(req, current) {
  const scene = req('GSceneMgr').GSceneMgr;
  const map = req('GSceneMap').GSceneMap.prototype;
  const coordinates = req('MapUtils').MapUtils;
  const npcBase = req('Npc').Npc.prototype;
  scene.modeMap.endless = 2700;
  let loading = null;
  async function load(p) {
    // Cocos finishes building a requested map even if the player logs out
    // during resource loading. Keep its room data until that promise settles.
    loading = p;
    try { await scene.go2Scene(p.state.run.selected.sceneID); }
    finally { if (loading === p) loading = null; }
  }
  const user = req('UserModel').UserModel, checkPlayer = user.checkPlayer;
  // The ordinary Player consumes world MP when UserModel.moveMode is on.
  // The original rogue avatar instead gates haste on its exploration MP and
  // applies const 56 and the equipped qinggong level to the native Runner.
  function sprintBonus(run) {
    const data=run.playerData, id=Number(data.WeapToSkill[2]);
    if (!id || id===7 || !(data.info.baseValueAy[29]>0)) return 0;
    return Math.min(200,req('CFMgr').getConstByID('56')*(1+.01*(data.skillMap[id]?.[0] || 0)));
  }
  function resetSprint(p) {
    const active=p.endlessSprint;
    if (active && cc.isValid(active.runner,true)) {
      active.runner.speed=active.speed;
      active.runner.running=active.running;
      if (active.avatar) {
        if (active.haste) Object.defineProperty(active.avatar,'getHasteModeBonus',active.haste);
        else delete active.avatar.getHasteModeBonus;
        active.avatar.n2ch=true;
      }
    }
    p.endlessSprint=null;
  }
  function syncSprint(room,p,run) {
    const active=p.endlessSprint;
    if (!active) return;
    const bonus=sprintBonus(run);
    if (!room.player) return;
    if (!bonus || active.runner.node!==room.player) return resetSprint(p);
    active.runner.speed=active.speed*(1+bonus/100);
  }
  function toggleSprint(p) {
    if (p.endlessSprint) { resetSprint(p); return false; }
    const run=p.state?.run, room=scene.scene, runner=room?.player?.getComponent('Runner');
    if (!runner || current()!==p || room.endlessRunID!==run?.id) return false;
    if (!sprintBonus(run)) {
      req('Alert').default.show(req('LangMgr').getText(run.playerData.info.baseValueAy[29]>0?912:82));
      return false;
    }
    const avatar=room.player.getComponent('Player');
    p.endlessSprint={runner,speed:runner.speed,running:runner.running,avatar,
      haste:avatar && Object.getOwnPropertyDescriptor(avatar,'getHasteModeBonus')};
    // Preserve native running animations. The run-specific percentage is
    // already applied to speed, so the pooled world avatar supplies no bonus.
    if (avatar) { avatar.getHasteModeBonus=()=>0; avatar.n2ch=true; }
    runner.running=1;
    syncSprint(room,p,run);
    return true;
  }
  user.checkPlayer = function(id, force) {
    if (scene.mode === scene.modeMap.endless && (loading || current())?.state?.run?.selected?.sceneID === Number(id)) {
      this.player = this.getRolePlayer(id, force);
      return;
    }
    return checkPlayer.apply(this, arguments);
  };
  // GSceneMgr normally adds ordinary partner, marriage, escort, world boss
  // and festival controllers after constructing the playable map prefab.
  const addScripts = scene.addScriptToScene;
  scene.addScriptToScene = function(node) {
    if (this.mode === this.modeMap.endless && node.getComponent('GSceneMap').endlessRunID) return;
    return addScripts.apply(this, arguments);
  };

  function addNPC(room, actor, point) {
    const position = coordinates.mapGameCoorConvert(point.x, point.y);
    actor.setPosition(position);
    room.add2Scene(actor);
    const cell = coordinates.gameCoor2Grid(position.x, position.y);
    const tile = room.grid.getNode(cell.x, cell.y);
    if (tile) {
      actor.endlessTile={tile,walkable:tile.walkable};
      tile.walkable = false;
    }
  }

  function removeNPC(room,node) {
    if (node.endlessTile) node.endlessTile.tile.walkable=node.endlessTile.walkable;
    room.removeFromScene(node);
  }

  function encounter(room, p, point, chestSlot) {
    const chest=chestSlot!==undefined;
    const node = new cc.Node(chest ? 'EndlessChest_'+chestSlot : 'EndlessEncounter');
    node.groupIndex = req('LayerMask').LayerMask.map;
    const npc = node.addComponent('RogueNpc');
    npc.setNpcID(p.state.run.selected.npcID);
    // Ordinary RogueNpc registers in the single ordinary RogueModel. Keep its
    // native sprite, animation and touch behavior, with a room-local owner.
    npc._state=chest?1:0;
    npc.onLoad = function() {
      npcBase.onLoad.call(this);
      if (this._state === 1) this.onStateCh();
    };
    npc.onDestroy = npcBase.onDestroy;
    npc.start = npc.openTaskTip = npc.addTalkEvt = npc.checkDutyTaskChange = () => {};
    npc.isDead = () => false;
    npc.updateBoxState = () => {};
    npc.reaction = () => {
      if (current() !== p || scene.scene !== room) return;
      if (chest && (p.state.run.phase!=='reward' || !p.state.run.chests.length)) return;
      p.interact();
    };
    addNPC(room, node, point);
    if (!chest) room._currentSceneNpc[npc.getNpcID()] = node;
    return npc;
  }

  function stone(room, point, action) {
    const id = Number(point.name);
    const node = new cc.Node('EndlessDragonCrystal');
    node.groupIndex = req('LayerMask').LayerMask.map;
    const npc = node.addComponent('Npc');
    npc.setNpcID(id);
    npc.start = npc.openTaskTip = npc.addTalkEvt = npc.checkDutyTaskChange = () => {};
    npc.isDead = () => false;
    npc.reaction = action;
    addNPC(room, node, point);
    room._currentSceneNpc[id] = node;
    return node;
  }

  function exit(room, p, point) {
    const node = new cc.Node('EndlessPassage');
    node.groupIndex = req('LayerMask').LayerMask.map;
    const npc = node.addComponent('RogueFloorNpc');
    npc.onLoad = npcBase.onLoad;
    npc.onDestroy = npcBase.onDestroy;
    npc.start = () => {};
    npc.reaction = () => {
      if (current() === p && scene.scene === room && p.state.run?.phase === 'cleared') p.act('next');
    };
    node.active = p.state.run.phase === 'cleared';
    room.endlessPassage = node;
    addNPC(room, node, point);
  }

  function updateActor(room, run) {
    const p=current(), count=run.phase==='reward'?run.chests.length:0;
    if (!p || !room.endlessAnchor) return;
    syncSprint(room,p,run);
    const guard=['fight','elite','boss'].includes(run.selected.kind);
    const hasActor=!count && run.selected.kind!=='chest' && !(guard && run.phase==='cleared');
    if (room.endlessEncounter && !hasActor) {
      removeNPC(room,room.endlessEncounter.node);
      room.endlessEncounter=null;
    }
    if (!room.endlessEncounter && hasActor) room.endlessEncounter=encounter(room,p,room.endlessAnchor);
    // The server settles the front reward page first. A boss's second box
    // remains in place after the first is opened, including on re-entry.
    const start=run.selected.kind==='boss'?Math.max(0,2-count):0;
    for (const [slot,chest] of room.endlessChests) if (slot<start || slot>=start+count) {
      removeNPC(room,chest.node);
      room.endlessChests.delete(slot);
    }
    for (let slot=start;slot<start+count;slot++) if (!room.endlessChests.has(slot)) {
      const position=room.endlessChestPoints[slot] || room.endlessAnchor;
      room.endlessChests.set(slot,encounter(room,p,position,slot));
    }
    if (room.endlessPassage) room.endlessPassage.active = run.phase === 'cleared';
  }

  const setMapData = map.setMapData;
  map.setMapData = function(data) {
    const p = loading || current(), selected = p?.state?.run?.selected;
    if (scene.mode !== scene.modeMap.endless || !selected || this.id !== selected.sceneID)
      return setMapData.call(this, data);
    const objects = data.layers.flatMap(layer => layer.objects || []);
    const spawn = objects.find(o => o.type === 'spawn' && o.name === 'chusheng') ||
      objects.find(o => o.type === 'spawn');
    const point = objects.find(o => o.type === 'rogueNPC' && Number(o.name) === 1);
    const passage = objects.find(o => o.type === 'rogueEx');
    const crystal = objects.find(o => o.type === 'npc' && Number(o.name) === 16073);
    const heavenStone = objects.find(o => o.type === 'npc' && Number(o.name) === 16316);
    // Original object scripts may start normal rogue tasks, portals and shops.
    // Retain physical scenery and the map's spawn/encounter/passage positions.
    const adapted = {...data, layers:data.layers.map(layer => !layer.objects ? layer :
      {...layer, objects:layer.objects.filter(o => o.type === 'spawn').map(o => ({...o}))})};
    this.addMountNpc = () => {};
    setMapData.call(this, adapted);
    const fallback = spawn || {x:data.width * data.tilewidth / 2, y:data.height * data.tileheight / 2};
    this.endlessAnchor=point || {...fallback,x:fallback.x-data.tilewidth};
    if (crystal) stone(this, crystal, () => { if (current() === p && scene.scene === this) p.openForge(); });
    exit(this,p,passage || heavenStone || {...fallback,x:fallback.x+data.tilewidth});
    const center=coordinates.pixel2Grid(this.endlessAnchor.x,this.endlessAnchor.y);
    this.endlessChestPoints=[this.endlessAnchor];
    for (const [dx,dy] of [[2,0],[-2,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]])
      if (this.grid.getNode(center.x+dx,center.y+dy)?.walkable)
        this.endlessChestPoints.push(coordinates.grid2pixcenter(center.x+dx,center.y+dy));
    this.endlessChests=new Map();
    this.endlessNodeID = selected.id;
    this.endlessRunID = p.state.run.id;
    updateActor(this,p.state.run);
  };

  const menu = req('MainMenuMgr').MainMenuMgr.prototype, setSceneUI = menu.setSceneUI;
  menu.setSceneUI = function(...args) {
    const result = setSceneUI.apply(this, args);
    if (scene.mode === scene.modeMap.endless && this._homeMain) this._homeMain.node.active = false;
    return result;
  };
  return {load,updateActor,toggleSprint,resetSprint};
}
