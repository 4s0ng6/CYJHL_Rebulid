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
  function weapon(run) {
    const data=run.playerData, uid=data.equipments[1];
    const item=uid && data.equips[uid] && req('ItemUtils').parseEq(uid,data.equips[uid]);
    return {equip:item?.itemID || 0, weapnDisplayID:item ? req('CFMgr').getItem(item.itemID,'item').equip : 0,
      weaponskinId:item?.weaponSkinId || 0};
  }
  function roomPlayer(p,id,force) {
    // The world avatar can still be loading a costume when the room opens.
    // A private pooled Player keeps those asynchronous texture loads separate.
    const pool=p.avatarPool ||= {};
    const reused=pool.Player;
    const node=user.getRolePlayer.call({entity:user.entity,playerPool:pool},id,force);
    if (reused) return node;
    const player=node.getComponent('Player'), costumes=node.getComponent('Costumes');
    // Player.update applies this percentage to Runner.coe on every moving
    // segment, including a path that started before the user changed skills.
    player.getHasteModeBonus = () => p.endlessSprint || 0;
    const refresh=player.refreshLook;
    player.refreshLook=function(data) {
      return refresh.call(this,p.state.run ? {...data,...weapon(p.state.run)} : data);
    };
    player.refreshLook(player.roleData);
    let pending=Promise.resolve();
    player.changePlayer=function(force) {
      const owned=()=>cc.isValid(node,true) && !!p.state.run && current()===p;
      // Costumes commits a skeleton after its asynchronous load. Finish the
      // previous load before starting another one on this same private node.
      pending=pending.then(async ()=>{
        if (!owned()) return;
        const look={...req('RoleOtherInfo').RoleOtherInfo.getRoleCoatBaseData(),...weapon(p.state.run)};
        if (force) costumes.hash='';
        await costumes.getRefreshDisplayPromise(look.sex,look.coat,look.fashi,look.equip,look.faceStr,look.head,
          look.sexState,look.weaponskinId,this.startActName);
        if (!owned()) return;
        this.skeleton?.setAnimation(0,this.startActName,true);
        this.setFashionAnim(look.coat,look.sex);
        this.addFashionBAnim(look.sex,look.backOrnament,this.startActName);
      }).catch(error=>cc.error(error));
    };
    return node;
  }
  function releasePlayer(p) {
    const node=p.avatarPool?.Player;
    if (node && cc.isValid(node,true)) node.destroy();
    if (node && user.player===node) user.player=null;
    p.avatarPool=null;
  }
  // Use the exploration role for the same eligibility and level bonus as
  // RogueMainAvatar. The world player's moveMode stays off in this room.
  function sprintBonus(run) {
    const data=run.playerData, id=Number(data.WeapToSkill[2]);
    const level=data.skillMap[id]?.[0];
    if (id===7 || !(level>0) || !(run.movement?.mp>0)) return 0;
    return Math.min(200,req('CFMgr').getConstByID('56')*(1+.01*level));
  }
  function resetSprint(p) {
    p.endlessSprint=0;
    const node=p.avatarPool?.Player;
    if (node && cc.isValid(node,true)) {
      node.getComponent('Runner').running=0;
      node.getComponent('Player').n2ch=true;
    }
  }
  function syncMovement(node,p,run) {
    if (!node || node!==p.avatarPool?.Player || !run.movement) return;
    const runner=node.getComponent('Runner');
    if (runner.speed!==run.movement.speed) {
      runner.speed=run.movement.speed;
      // Runner caches its base velocity at each waypoint. Preserve the path
      // and its completion callback when changing qinggong halfway through.
      if (runner._path?.length) runner.gotoPos(runner.nxtPx,runner.nxtPy);
    }
    if (p.endlessSprint) p.endlessSprint=sprintBonus(run);
    const running=p.endlessSprint ? 1 : 0;
    if (runner.running!==running) {
      runner.running=running;
      node.getComponent('Player').n2ch=true;
    }
  }
  function toggleSprint(p) {
    if (p.endlessSprint) { resetSprint(p); return false; }
    const run=p.state?.run, room=scene.scene;
    if (!run?.movement || !room?.player || current()!==p || room.endlessRunID!==run.id) return false;
    p.endlessSprint=sprintBonus(run);
    if (!p.endlessSprint) {
      req('Alert').default.show(req('LangMgr').getText(run.movement.mp>0?912:82));
      return false;
    }
    syncMovement(room.player,p,run);
    return true;
  }
  user.checkPlayer = function(id, force) {
    const p=loading || current();
    if (scene.mode === scene.modeMap.endless && p?.state?.run?.selected?.sceneID === Number(id)) {
      this.player = roomPlayer(p,id,force);
      syncMovement(this.player,p,p.state.run);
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
    // Scale sprite, bounce, shadow and native hit test together.
    if (chest && room.endlessChestPoints.length===2) node.scale=.78;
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
      if (current() === p && scene.scene === room && p.state.run?.phase === 'cleared') p.showNext();
    };
    node.active = p.state.run.phase === 'cleared';
    room.endlessPassage = node;
    addNPC(room, node, point);
  }

  function updateActor(room, run) {
    const p=current(), count=run.phase==='reward'?run.chests.length:0;
    if (!p || !room.endlessAnchor) return;
    syncMovement(room.player,p,run);
    const avatar=room.player?.getComponent('Player');
    if (avatar && room.player===p.avatarPool?.Player) {
      const look=weapon(run), before=avatar.roleData;
      if (before.equip!==look.equip || before.weaponskinId!==look.weaponskinId) {
        avatar.refreshLook(before);
        avatar.changePlayer();
      }
    }
    const guard=['fight','elite','boss'].includes(run.selected.kind);
    const hasActor=!count && run.selected.kind!=='chest' && !(guard && run.phase==='cleared');
    if (room.endlessEncounter && !hasActor) {
      removeNPC(room,room.endlessEncounter.node);
      room.endlessEncounter=null;
    }
    if (!room.endlessEncounter && hasActor) room.endlessEncounter=encounter(room,p,room.endlessAnchor);
    // The server settles the front reward page first. A boss's second box
    // remains in place after the first is opened, including on re-entry.
    const start=room.endlessChestPoints.length===2 ? Math.max(0,2-count) : 0;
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

  function chestPoints(room,data,boss) {
    const anchor=room.endlessAnchor;
    if (!boss) return [anchor];
    // Keep the pair centred on the arena's NPC marker, which is not always
    // a tile centre. The crystal and exit have already reserved their cells.
    const point=(dx,dy)=>{
      const x=anchor.x+dx*data.tilewidth, y=anchor.y+dy*data.tileheight;
      const cell=coordinates.pixel2Grid(x,y);
      return room.grid.getNode(cell.x,cell.y)?.walkable ? {x,y} : null;
    };
    // Leave the approach lane free for the avatar and its overhead name.
    for (const [x,y] of [[1.5,-1],[1.5,0],[1,-1],[1,0],[1,1]]) {
      const pair=[point(-x,y),point(x,y)];
      if (pair.every(Boolean)) return pair;
    }
    const side=point(2,0) || point(-2,0) || point(0,-2) || point(0,2);
    return [anchor,side || point(1,0) || point(-1,0) || point(0,-1) || point(0,1)];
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
    this.endlessChestPoints=chestPoints(this,data,selected.kind==='boss' || p.state.run.chests.length>1);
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
  return {load,updateActor,toggleSprint,resetSprint,releasePlayer};
}
