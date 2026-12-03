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
      return (
        target === this.performer
          ? Promise.resolve()
          : this.performer.castItem(target, a[5])
      ).then(() => target.useMedicine(a[5], a[6], a[7], a[9]));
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
