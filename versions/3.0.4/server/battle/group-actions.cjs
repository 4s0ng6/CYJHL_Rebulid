// Group turns are scheduled here. The original runtime still calculates skills,
// effects, cooldowns and medicine values; it must not auto-run a paired opponent.
const store = require("../store.cjs");
const T = require("../config/tables.json");
const B = require("../config/battle-config.json").tables;
const original = require("../original.cjs");
const protection = require("./group-protection.cjs");
function mpAvailable(player,skillID){
  const rules=original.originalRequire('CFMgr').localFiveSchoolCombat;
  return rules?.canUseAtActionStart?rules.canUseAtActionStart(player,skillID):player.isMpAvailable(skillID);
}

function prepare(bs, actor, target, group) {
  if (group) {
    require("./group-cast.cjs").install(bs, group);
    require("./group-status.cjs").bind(bs, group);
    bs._turn = group.round - 1;
  }
  bs.over = false;
  bs.esced = false;
  bs.attacker = actor;
  bs.defender = target;
  bs.entityA = actor.team === 2 ? target : actor;
  bs.entityB = actor.team === 2 ? actor : target;
  actor._battleSystem = target._battleSystem = bs;
  actor.opponent = target;
  target.opponent = actor;
  actor.defaultTarget=target;target.defaultTarget=actor;
  actor.auto = target.auto = 0;
  if (group) actor.resolveYueCharge?.();
  bs.attackerCheck = function () {};
  if (group && !bs.groupCastInstalled) {
    const cast = bs.castSkill;
    bs.castSkill = function (id, skillID, itemID, useMp, ...args) {
      const attacker = this.attacker;
      const chosen = require("./group-status.cjs").attackTarget(
        group,
        attacker,
        this.defender,
        this,
      );
      this.defender = chosen;
      if (this.entityA === attacker) this.entityB = chosen;
      else this.entityA = chosen;
      chosen._battleSystem = this;
      attacker.opponent = chosen;
      if (args[0] === undefined && [1993, 1986].includes(Number(skillID)))
        args[0] = false;
      const before = this.actions.length,
        result = cast.call(this, id, skillID, itemID, useMp, ...args);
      if (
        this.actions
          .slice(before)
          .some((r) => r.btInfo?.skillID === Number(skillID))
      )
        require("./group-phases.cjs").summon(group, attacker, Number(skillID));
      return result;
    };
    bs.groupCastInstalled = true;
  }
}

function pass(bs) {
  const pstatus = original
    .originalRequire("BattleInfoRecorder")
    .getStatus(bs.entityA, bs.entityB);
  bs.actions.push({ type: 4, bID: bs.attacker.battleID, pstatus });
  bs.turnStart();
  bs.turnEnds();
}

function allowedItem(g, item) {
  const formation = B.fightarray[g.formationId];
  return (!item.fightlimit.length || item.fightlimit.includes(g.formationId)) &&
    (!formation.item.length || formation.item.includes(item.ID)) &&
    !(g.shengyuanHell && item.ID === 8067);
}

// MPBattleUIBase.processUsedItem spends the formation quota for everyone.
// Each new formation has its own quota. A roster refresh keeps the balance.
function medicineLimits(formationID) {
  const limits = {};
  for (const entry of B.fightarray[formationID].ItemNum.split('|')) {
    if (!entry || entry === '0') continue;
    const [id, amount] = entry.split(',').map(Number);
    limits[id] = amount;
  }
  return limits;
}

// MpMgrBase reads ivSks before it builds the actors. BuffSet alone misses
// both thrown items (24) and recovery items with an attached skill (33).
// Use the formation's public item table, never the contents of a player's bag.
const skillItems = Object.values(T.item).filter(item =>
  item.Type === 2 && (item.Effect === 24 || item.Effect === 33));
function medicineSkills(g) {
  const ids = new Set();
  for (const item of skillItems) {
    if (!allowedItem(g, item)) continue;
    if (item.Effect === 24) ids.add(item.Data1);
    else for (let i = 1; Object.hasOwn(item, 'Property' + i); i++)
      if (item['Property' + i] === 5) ids.add(item['Data' + i]);
  }
  return [...ids];
}

function medicineTarget(g, player, item, id) {
  // The UI keeps the selected enemy when opening either medicine picker.
  if (!id || id === '0' || (Object.hasOwn(g.enemies, id) && !g.enemies[id].friendly)) return player;
  if (!Object.hasOwn(g.players, id) || g.escaped.has(String(id))) return null;
  const ally = g.players[id];
  if (ally !== player && [24, 33].includes(item.Effect)) return null;
  return !ally.isDead && ally.hp.remaining > 0 ? ally : null;
}

function validateMedicine(g, player, p, temporary) {
  const id = Number(p.itemID), item = T.item[id], role = store.get();
  const count = temporary ? role.towerRun?.items?.[id] : role.itemObj[id];
  if (!item || item.Type !== 2 || !Number.isSafeInteger(count) || count < 1)
    return temporary ? "本场无法使用该临时塔物品" : "背包中没有该药品";
  if (player.getItemCD(id) > 0) return "药品尚在冷却中";
  if (!allowedItem(g, item) || player.notUsePotion() || player.hasEffectType(238))
    return "本场战斗无法使用该物品";
  const limit = g.itemLimits?.[id];
  if (limit != null) {
    const reserved = Object.entries(g.pendingCommands || {}).filter(([owner, input]) =>
      owner !== String(store.roleID()) && !g.acted.has(owner) &&
      Number(input.action) === 2 && Number(input.itemID) === id).length;
    if (reserved >= limit) return "本场队伍可用次数已用完或已有队友选择";
  }
  if (item.Effect === 80) return "当前多人战斗不支持该复活药";
  if (![2, 3, 6, 23, 24, 25, 33].includes(item.Effect))
    return "该物品需要在战斗外使用";
  if (!medicineTarget(g, player, item, p.targetID)) return "请选择有效的用药目标";
  return null;
}

function validate(g, player, p, action, skillID) {
  if (![1, 2, 3, 4, 5, 7, 8, 10, 22].includes(action)) return "群战行动无效";
  if (action === 1) {
    const ultimate = skillID !== player.attackSkillEquipped;
    if (
      !player.getSkill(skillID) ||
      (ultimate &&
        !require("./group-status.cjs").skills(g, player).includes(skillID)) ||
      (ultimate && !mpAvailable(player,skillID)) ||
      !player.isUltimateSkillAvailable(skillID)
    )
      return "技能条件、内力或冷却不满足";
  }
  if (action === 2) return validateMedicine(g, player, p,
    g.towerBattle && B.lh_temporary[Number(p.itemID)]);
  if (action === 3 && (player.notBeginBreathe() || player.hasEffectType(238)))
    return "当前状态无法吸气";
  if (action === 10) {
    if (player.hasEffectType(222)) return "当前状态无法移动";
    if (typeof p.position !== "string" || !/^[0-3]\|[0-3]$/.test(p.position) ||
        p.position === g.positions[store.roleID()].join("|"))
      return "移动位置无效";
    const xy = p.position.split("|").map(Number);
    if (
      require('./group-positions.cjs').occupied(g,1,String(store.roleID()),true).some(pos=>pos[0]===xy[0]&&pos[1]===xy[1])
    )
      return "该位置已有我方单位";
  }
  if (action === 22 && !g.partners[store.roleID()]?.partnerId)
    return "尚未配置出战伙伴";
  if(action===22&&!g.partners[store.roleID()].active&&!require('./group-positions.cjs').partner(g,store.roleID()))return '没有可放置伙伴的空位';
  return null;
}

function act(g, bs, player, p, action, skillID) {
  original.originalRequire('CFMgr').localFiveSchoolCombat?.beginAction(player);
  if (player.isFrozen || player.forbidden) return pass(bs);
  if (action === 1) {
    const before=player.turn;
    const invoke=()=>bs.castSkill(player.battleID, skillID, 0, (skillID===player.attackSkillEquipped?original.originalRequire('MadUtils').isNormalEnhancementAvailable(player,skillID):player.isMpAvailable(skillID))?Number(p.useMp)||0:0);
    const result=skillID===protection.skillID ? protection.cast(g,bs,player,p.targetID,invoke) : invoke();
    // Earlier queued actors may remove recovery, drain MP or seal a skill.
    // A rejected native cast still consumes this scheduled group action.
    if(player.turn===before&&!bs.over)pass(bs);
    return result;
  }
  if (action === 3) return validate(g, player, p, action) ? pass(bs) : bs.breathe(player.battleID);
  if (action === 4) return player.action();
  if (action === 5) {
    player.hp.remaining = 0;
    player.isDead = true;
    return pass(bs);
  }
  if (action === 2) {
    // Recheck stock, control effects and the recipient after earlier actors.
    if (validate(g, player, p, action)) return pass(bs);
    const itemID = Number(p.itemID), item = T.item[itemID],
      recipient = medicineTarget(g, player, item, p.targetID);
    if (recipient === player) {
      bs.usePotion(player.battleID, itemID);
    } else {
      switch (item.Effect) {
        case 2:
          recipient.heal(item.Data1, true);
          break;
        case 3:
          recipient.recoverMp(item.Data1, true);
          break;
        case 6:
          recipient.hp.limit = Math.min(
            recipient.hp.finalValue,
            recipient.hp.limit + item.Data1,
          );
          break;
        case 23:
          recipient.hp.init();
          recipient.mp.init();
          break;
        case 25:
          recipient.heal(item.Data1, true);
          recipient.recoverMp(item.Data2, true);
          break;
      }
      player.add2ItemCD(itemID);
      // Match BattleSystem.usePotion's snapshot before turn-end effects.
      bs.actions.push({type: 2, bID: player.battleID, recipient: recipient.battleID,
        itemid: itemID, pstatus: original.originalRequire("BattleInfoRecorder")
          .getStatus(player, recipient)});
      pass(bs);
    }
    if (g.itemLimits?.[itemID] != null) g.itemLimits[itemID]--;
    (g.pendingMedicine ||= {})[store.roleID()] = itemID;
    return;
  }
  if (action === 10) {
    if (validate(g, player, p, action)) return pass(bs);
    const xy = String(p.position).split("|").map(Number);
    g.positions[store.roleID()] = xy;
    pass(bs);
    return { move: [String(player.battleID), ...xy] };
  }
  pass(bs); // Skip advances the turn without making an attack.
}

module.exports = { prepare, pass, validate, act, mpAvailable, medicineSkills, medicineLimits };
