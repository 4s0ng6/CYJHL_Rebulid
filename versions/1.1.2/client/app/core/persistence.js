import {status} from './state.js';
export function installPersistence(state,req){const {RoleBaseInfo}=req('RoleBaseInfo');
    setInterval(async () => {
      if (!state.ready || state.saving || state.conflict || state.managing) return;
      try {
        await state.save();
      } catch (e) {
        status("保存失败：" + e.message);
      }
    }, 10000);
    state.save = async function () {
      const scene=req("GSceneMgr").GSceneMgr;
      // Native multiplayer owns inventory and combat state on the server.
      // Don't race those socket transactions with a full local-role snapshot.
      if (
        !state.ready ||
        state.managing ||
        state.saving ||
        state.reloading ||
        state.rebirthPending ||
        state.enteringCopy ||
        state.conflict ||
        state.pendingRequests ||
        state.pendingSoloBattle ||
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
        const {sessionID,sessionGeneration,roleID,serverID,lifeEpoch,revision}=state;
        const active=()=>sessionID===state.sessionID && sessionGeneration===state.sessionGeneration &&
          roleID===state.roleID && serverID===state.serverID && lifeEpoch===state.lifeEpoch;
        const response=await fetch('/local/save-base',{cache:'no-store'});
        const base=await response.json();
        if (!active() || revision!==state.revision || state.managing) return;
        if (!response.ok) throw Error(base.error||'无法读取存档状态');
        if (Number(base.roleID)!==Number(roleID)||Number(base.serverID)!==Number(serverID)) return;
        // A use-item timeout or reload can invalidate the snapshot while this
        // read is in flight. Recheck before projecting any local inventory.
        if(!state.ready||state.conflict||state.reloading||state.pendingRequests)return;
        // A personal on-hook session owns its start snapshot until settlement.
        // Its original completion notifications apply the final values locally.
        // Hired workers are independent and do not suspend normal role saves.
        if(base.busy)return;
        if (base.adminRevision!==state.adminRevision)
          return status("属性已更新，请点“重新读档”应用");
        if(base.revision!==revision){
          state.conflict=true;state.ready=false;
          throw Error('角色版本已变化，请重新读档');
        }
        const source={revision,sessionID,lifeEpoch,baseValueAy:base.baseValueAy.slice()};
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
        // Never re-credit a previously capped snapshot after a server-side spend.
        // Leave the live Cocos values untouched until the next load.
        const exceeded=new Set();
        for(const [key,max] of Object.entries(globalThis.MapleCompatibility.limits)){
          if(source.baseValueAy[key]<=max)continue;
          exceeded.add(key);
          if(state.exceededBalances?.has(key))source.baseValueAy[key]=base.baseValueAy[key];
        }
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
        // resetRoleAllData initializes skills 1–9. Native creation grants only 1–8.
        // A first save must not turn the unlearned reading placeholder into progress.
        const reading = SkillTable.dic[9];
        const placeholder = base.creationVersion === 1 && !base.readingLearned &&
          reading?.lv === 1 && reading.pgr === 0 && reading.brlv === 1;
        source.skillMap = Object.fromEntries(
          Object.entries(SkillTable.dic).filter(([id]) => id !== "9" || !placeholder).map(([id, item]) => [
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
        if(!active())return;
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
        state.exceededBalances=exceeded;
        if(current)state.applyAchievementData?.(data.achievementData,true);
        status("本机存档已保存");
      } finally {
        state.saving = false;
      }
    };
}
