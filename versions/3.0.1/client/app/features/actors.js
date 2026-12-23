export function installActors({req,S,rpc}){
const {RoleBaseInfo}=req('RoleBaseInfo');
    const appearance = req("MadUtilsTS").MadUtilsTS,
      parseAppearance = appearance.parseRoleInfo;
    appearance.parseRoleInfo = function (data) {
      return {
        ...parseAppearance.call(this, data),
        weaponItemID: Number(data[4]) || 0,
      };
    };
    const spineUtils = req("SpineUtils").SpineUtils,
      createMPJson = spineUtils.createSkeletonJsonMP;
    spineUtils.createSkeletonJsonMP = function (
      base,
      actions,
      skin,
      hair,
      ...rest
    ) {
      // APK hair assets may contain a named Spine skin instead of a slot map.
      // Passing its "name" metadata as a slot aborts every following actor.
      if (skin) {
        const value = JSON.parse(skin);
        if (value.skin) skin = JSON.stringify(value.skin);
      }
      if (hair) {
        const value = JSON.parse(hair);
        hair = JSON.stringify(
          value.attachments || value.skin?.attachments || value.a || value,
        );
      }
      return createMPJson.call(this, base, actions, skin, hair, ...rest);
    };
    req("PlayerActor").PlayerActor.prototype.createSkeletonData = function (
      actions,
    ) {
      let type =
          req("CFMgr").getItem(this.playerInfo?.weaponItemID, "item")
            ?.WeaponType || 0,
        weapon = this.weaponID;
      if (this.weaponskinId) {
        const skin = req("CFMgr").getItem(this.weaponskinId, "weaponskin");
        if (skin) {
          weapon = skin.equip;
          type = skin.WeaponType;
        }
      }
      const json = req("SpineUtils").SpineUtils.createSkeletonJsonMP(
        this.skeletonStr,
        actions,
        this.skinStr,
        this.hairStr,
        weapon,
        this.face,
        this.headStr,
        type,
      );
      return this.getSkeletonData(
        json,
        this.atlas,
        this.textures,
        this.textureNames,
      );
    };
    const mpActor = req("MpActor").MpActor.prototype,
      setMpSkeleton = mpActor.setSkeletonData,
      mpUpdate = mpActor.update;
    const states = req("MPlayerState").MPlayerState;
    const action = req("AtkActionBase").AtkActionBase.prototype;
    // The room's juggler advances Spine and movement. These two native
    // components take raw frame time, even when the attack is at 2x or 3x.
    for (const name of ["Projectile", "BezierCurve"]) {
      const proto = req(name)[name].prototype, update = proto.update;
      proto.update = function (dt) {
        const panel = S.group?.mgr?.battleUI, parent = this.node.parent;
        if (panel?.effectLayer && (parent === panel.effectLayer || parent?.parent === panel.effectLayer))
          dt *= panel.localAnimationController?.finalSpeed ?? 1;
        return update.call(this, dt);
      };
    }
    const facingTarget = new WeakMap();
    const returnOnIdle = new WeakSet();
    const setGrid = mpActor.setGrid;
    mpActor.setGrid = function (x, y) {
      const result = setGrid.call(this, x, y);
      // MovAction moves the pawn, but the selection mark is a sibling.
      // Match ON_MPPVE_TARGET_CHANGE without dispatching a new selection.
      const panel = S.group?.mgr?.battleUI;
      if (panel?.myTarget === this)
        panel.selectIcon.setPosition(this.node.x, this.node.y + 50);
      return result;
    };
    const setFront = mpActor.setFront;
    mpActor.setFront = function (front) {
      // The native action compares Y with >=, including when targeting itself.
      // Consume just that first comparison. Move=5 explicitly turns again.
      const target = facingTarget.get(this);
      if (target) {
        facingTarget.delete(this);
        const dy = this.node.y - target.node.y;
        front = dy === 0 ? this.front : dy > 0;
      }
      returnOnIdle.delete(this);
      return setFront.call(this, front);
    };
    for (const name of ["movePlayer2AtkPos", "moveTargetAtkPos", "playAtkAction", "playTargetAtkAction", "counterAtk"]) {
      const play = action[name];
      action[name] = function (...args) {
        const counter = name === "counterAtk";
        let actor = this.performer;
        if (counter) actor = this.actorDic[args[0][3][0]];
        if (name === "moveTargetAtkPos") actor = args[1];
        if (name === "playTargetAtkAction") actor = args[0];
        const target = counter ? this.performer : this.actorDic[this.targets?.[0]?.[0]];
        if (!actor || !target) return play.apply(this, args);
        facingTarget.set(actor, target);
        try {
          return play.apply(this, args);
        } finally {
          facingTarget.delete(actor);
        }
      };
    }
    for (const name of ["atk", "atkB", "hit"]) {
      const play = mpActor[name];
      mpActor[name] = function (...args) {
        const state = this.state, index = this.animIndex;
        const result = play.apply(this, args);
        // A feat with no actor motion can still play sounds and apply buffs.
        // Native code starts a new animIndex for every real track. Reaction
        // 1 starts its hit asynchronously after the pursuit effect finishes.
        if (this.state !== state && this.animIndex === index &&
            !(name === "hit" && Number(args[2]) === 1)) this.state = state;
        return result;
      };
    }
    const reset = mpActor.reset, setIdleAnim = mpActor.setIdleAnim;
    mpActor.reset = function () {
      const previousFront = this.front;
      if (previousFront !== this._initFront && !this.dead() &&
          this.state !== states.IDLE && (this.completeCb?.[1] || this.state === states.HIT)) {
        // A previous action can return to its grid while a newer hit is still
        // playing. Preserve that track, its mirror and its completion handler.
        const grid = req("MpBattleUtils").MpBattleUtils.toPixels(this.gridX, this.gridY);
        this.node.setPosition(grid.x, grid.y);
        returnOnIdle.add(this);
        return;
      }
      const result = reset.apply(this, arguments);
      // An attack may finish in standA/B before returning from behind its
      // target. Native reset flips the node but leaves that idle track playing.
      if (this.front !== previousFront && this.state === states.IDLE) this.setIdleAnim();
      return result;
    };
    mpActor.setIdleAnim = function () {
      if (returnOnIdle.has(this)) this.setFront(this._initFront);
      return setIdleAnim.apply(this, arguments);
    };
    mpActor.setSkeletonData = function (data) {
      this.skeleton.setAnimationCacheMode(
        sp.Skeleton.AnimationCacheMode.REALTIME,
      );
      const changed = this.skeleton.skeletonData !== data;
      setMpSkeleton.call(this, data);
      this.skeleton.defaultSkin = this.skin || "default";
      // Front-facing idle animations rely on setup attachments. Switching
      // from the base skin does not attach slots absent from that base skin.
      if (changed) this.skeleton.setSlotsToSetupPose();
    };
    mpActor.update = function (dt) {
      mpUpdate?.call(this, dt);
      const cb = this.completeCb;
      if (!cb?.[1]) {
        this.localComplete = null;
        return;
      }
      if (this.localComplete !== cb[1]) {
        this.localComplete = cb[1];
        this.localElapsed = 0;
      }
      this.localElapsed += Math.min(dt, 0.5);
      const anim = this.skeleton?.skeletonData
        ?.getRuntimeData?.()
        ?.findAnimation?.(cb[0]);
      if (this.localElapsed > Math.max(5, (anim?.duration || 1) * 3 + 2)) {
        S.groupAnimationTimeouts ||= [];
        S.groupAnimationTimeouts.push({ actor: this.id, animation: cb[0] });
        const done = cb[1];
        cb[0] = cb[1] = null;
        this.localComplete = null;
        done();
      }
    };
    const useItem = req("UseItemAction").UseItemAction.prototype,
      playItem = useItem.takeActions;
    useItem.takeActions = function () {
      if (this.item.length !== 10) return playItem.call(this);
      const a = this.item,
        target = this.actorDic[a[4]];
      this.btPanel.processUsedItem(a[5], this.performer.id);
      const effect = req('CFMgr').getItem(a[5], 'item').Effect;
      const [throwFx, drinkFx] = effect === 2 ? ['TZxueyao', 'Qhongqrs']
        : effect === 3 ? ['TZlanyao', 'Qlanqrs'] : ['TZgongnengyao', 'QjinqiRS'];
      const loaded = name => cc.assetManager.getBundle('mpbattleres')?.get(name+'/'+name, sp.SkeletonData);
      const cast = target !== this.performer && loaded(throwFx)
        ? this.performer.castItem(target, a[5]) : Promise.resolve();
      // A missing local effect must not block a turn already paid for.
      return cast.then(() => loaded(drinkFx)
        ? target.useMedicine(a[5], a[6], a[7], a[9])
        : target.updateStatus(a[6], a[7], a[9], target.sd));
    };
    const mpUI = req("MPBattleUIBase").MPBattleUIBase.prototype,
      addItem2Cd = mpUI.addItem2Cd;
    mpUI.addItem2Cd = function (itemID) {
      if (S.group?.mgr?.battleUI !== this) return addItem2Cd.call(this, itemID);
      // The local server already publishes the authoritative inventory count.
      // Animation playback only records cooldown; it must not consume it again.
      const item = req("CFMgr").getItem(itemID, "item");
      this.itemID2R[item.cd_public] = { r: this.turn, cd: item.fightcold };
    };

}
