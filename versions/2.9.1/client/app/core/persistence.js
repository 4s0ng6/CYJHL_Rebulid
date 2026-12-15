import {status} from './state.js';
export function installPersistence(state,req){const {RoleBaseInfo}=req('RoleBaseInfo');
    setInterval(async () => {
      if (!state.ready || state.saving || state.conflict) return;
      try {
        const r = await fetch("/api/role").then((r) => r.json());
        if ((r.adminRevision || 0) !== state.adminRevision) {
          status("属性已更新，请点“重新读档”应用");
          return;
        }
        await state.save();
      } catch (e) {
        status("保存失败：" + e.message);
      }
    }, 10000);
    state.save = async function () {
      const scene=req("GSceneMgr").GSceneMgr;
      const exploringEndless = () => state.endlessTransition ||
        (scene.modeMap.endless !== undefined && scene.mode === scene.modeMap.endless);
      // Native multiplayer owns inventory and combat state on the server.
      // Don't race those socket transactions with a full local-role snapshot.
      if (
        !state.ready ||
        state.saving ||
        state.reloading ||
        state.rebirthPending ||
        state.enteringCopy ||
        state.conflict ||
        state.pendingRequests ||
        state.pendingSoloBattle ||
        exploringEndless() ||
        [2,4,5,scene.modeMap.rogue].includes(scene.mode) ||
        !scene.curSceneID ||
        req("BattleMgr").BattleMgr.inBattle
      )
        return;
      state.saving = true;
      try {
        const { UserModel } = req("UserModel"),
          { SkillTable } = req("SkillTable"),
          { GameStates } = req("GameStates");
        const source = await fetch("/api/role").then((r) => r.json());
        // A use-item timeout or reload can invalidate the snapshot while this
        // read is in flight. Recheck before projecting any local inventory.
        if(!state.ready||state.conflict||state.reloading||state.pendingRequests||exploringEndless())return;
        // A personal on-hook session owns its start snapshot until settlement.
        // Its original completion notifications apply the final values locally.
        // Hired workers are independent and do not suspend normal role saves.
        if(source.training||source.skillBreak||source.woodTraining||source.gathering)return;
        if ((source.adminRevision || 0) !== state.adminRevision) return;
        source.revision = state.revision;
        source.sessionID = state.sessionID;
        source.lifeEpoch = state.lifeEpoch;
        const fields = [
          "userAccount",
          "userName",
          "birthPlaceId",
          "sexId",
          "birthIdId",
          "appearId",
          "talentId",
          "armStrong",
          "shenFa",
          "bone",
          "understanding",
          "hpBase",
          "mpBase",
          "hitChBase",
          "dodgeBase",
          "atkBase",
          "defenseBase",
          "luckBase",
          "exp",
          "escapeChBase",
          "ageBase",
          "appearBase",
          "evilness",
          "school",
          "hungerBase",
          "thirstBase",
          "nsResistBase",
          "hpRemaining",
          "hpLimit",
          "mpRemaining",
          "thirstRemaining",
          "hungerRemaining",
          "mpTrained",
          "artLevel",
          "potentials",
          "coins",
          "totalGameTime",
          "baseArmStrong",
          "baseShenFa",
          "baseBone",
          "baseUnderstanding",
          "numDeaths",
          "numStuffed",
          "thirst0Time",
        ];
        fields.forEach((k, i) => {
          if (RoleBaseInfo[k] !== undefined)
            source.baseValueAy[i] = RoleBaseInfo[k];
        });
        const entity = UserModel.entity;
        source.baseValueAy[18] = entity.exp;
        source.baseValueAy[27] = entity.hp.remaining;
        source.baseValueAy[28] = entity.hp.limit;
        source.baseValueAy[29] = entity.mp.remaining;
        source.baseValueAy[31] = entity.hunger.remaining;
        source.baseValueAy[36] = entity.totalGameTime.gameTime;
        source.itemObj = Object.fromEntries(
          Object.entries(RoleBaseInfo._itemObj).map(([id, item]) => [
            id,
            item.numbers,
          ]),
        );
        source.equipments = RoleBaseInfo.equipments;
        source.taskLog = RoleBaseInfo.taskLog;
        source.acceptTaskOrder = RoleBaseInfo.taskOrder;
        source.finishTaskObj = Object.entries(RoleBaseInfo.finishTaskObj).map(
          ([k, v]) => k + "," + v,
        );
        source.acceptTaskArray = Object.keys(RoleBaseInfo.requireTaskObj).map(
          Number,
        );
        source.skillMap = Object.fromEntries(
          Object.entries(SkillTable.dic).map(([id, item]) => [
            id,
            [item.lv, item.pgr, item.brlv],
          ]),
        );
        source.PlayerEquip = Object.fromEntries(
          Object.entries(req("InventoryModel").InventoryModel.equipmentDic).map(
            ([id, e]) => [
              id,
              e.type === 1
                ? [1, e.num, e.weaponSkinId || 0]
                : [
                    2,
                    e.itemID,
                    e.attrs,
                    Array.isArray(e.crystalIds) ? e.crystalIds : 0,
                    e.weaponSkinId || 0,
                  ],
            ],
          ),
        );
        source.map = {
          savedMapID: String(req("GSceneMgr").GSceneMgr.curSceneID || 1004),
          spawnX: UserModel.playerPos.x,
          spawnY: UserModel.playerPos.y,
        };
        if (!state.ready || state.conflict || state.reloading || state.pendingRequests) return;
        const r = await fetch("/local/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(source),
        });
        const data = await r.json();
        if (!r.ok) {
          if (r.status === 409) {
            state.conflict = true;
            state.ready = false;
          }
          throw Error(data.error || "角色版本已变化，请重新读档");
        }
        // A reward RPC can finish while this save response is in transit.
        // Its newer ledger must not be replaced by the older save snapshot.
        const current = data.revision >= state.revision;
        state.revision = Math.max(state.revision, data.revision);
        if(current)state.applyAchievementData?.(data.achievementData,true);
        status("云端存档已保存");
      } finally {
        state.saving = false;
      }
    };
}
