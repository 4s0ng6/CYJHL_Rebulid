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
  if (action === 2) {
    const id = Number(p.itemID),
      item = T.item[id],
      r = store.get();
    if (!item || item.Type !== 2 || !(r.itemObj[id] > 0))
      return "背包中没有该药品";
    if (player.getItemCD(id) > 0) return "药品尚在冷却中";
    const f = B.fightarray[g.formationId];
    if (
      (item.fightlimit.length && !item.fightlimit.includes(g.formationId)) ||
      (f.item.length && !f.item.includes(id)) ||
      (g.shengyuanHell && id === 8067)
    )
      return "本场战斗无法使用该物品";
    if (![2, 3, 6, 23, 24, 25, 33].includes(item.Effect))
      return "该物品需要在战斗外使用";
    if (p.targetID && !g.players[p.targetID]) return "请选择我方角色";
  }
  if (action === 10) {
    const xy = String(p.position || "")
      .split("|")
      .map(Number);
    if (
      xy.length !== 2 ||
      xy.some((n) => !Number.isInteger(n) || n < 0 || n > 3)
    )
      return "移动位置无效";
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
  if (action === 3) return bs.breathe(player.battleID);
  if (action === 4) return player.action();
  if (action === 5) {
    player.hp.remaining = 0;
    player.isDead = true;
    return pass(bs);
  }
  if (action === 2) {
    const itemID = Number(p.itemID),
      recipient = g.players[p.targetID] || player;
    if (g.teamEncounter) {
      // A queued item may have disappeared while waiting for the party.
      const count = store.get().itemObj[itemID];
      if (!Number.isSafeInteger(count) || count < 1) return pass(bs);
    }
    if (g.shengyuanHell && itemID === 8067) return pass(bs);
    if (recipient === player || [24, 33].includes(T.item[itemID].Effect)) {
      bs.usePotion(player.battleID, itemID);
    } else {
      const item = T.item[itemID];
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
      pass(bs);
    }
    // The shared round persists medicine with all participants' vitals.
    // A separate write here could interrupt the turn after the heal.
    if (g.teamEncounter) (g.pendingMedicine ||= {})[store.roleID()] = itemID;
    else store.update(r => { r.itemObj[itemID]--; });
    return {
      medicine: [
        String(player.battleID),
        String(recipient.battleID),
        itemID,
        recipient.hp.remaining,
        recipient.hp.limit,
        recipient.mp.remaining,
      ],
    };
  }
  if (action === 10) {
    const xy = String(p.position).split("|").map(Number);
    g.positions[store.roleID()] = xy;
    pass(bs);
    return { move: [String(player.battleID), ...xy] };
  }
  pass(bs); // Skip advances the turn without making an attack.
}

module.exports = { prepare, pass, validate, act, mpAvailable };
