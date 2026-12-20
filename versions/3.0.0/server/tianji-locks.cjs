const crypto = require("crypto"),
  B = require("./config/battle-config.json").tables;
function rows(team) {
  team.tianjiLocks ||= {};
  return Object.values(B.gear)
    .filter((g) => g.type === 6)
    .map((g) => {
      if (!team.tianjiLocks[g.id]) {
        const choices = Object.values(B.Tianjilock).filter(
            (l) => l.gearID === g.id,
          ),
          lock = choices[crypto.randomInt(choices.length)];
        team.tianjiLocks[g.id] = {
          gearId: g.id,
          lockId: lock.id,
          status: team.gears?.includes(g.id) ? 1 : 0,
          eventID: 0,
          initTimes: lock.times,
          leftTimes: lock.times,
          openedRightKeyHole: [],
          openedWrongKeyHole: [],
          triggerID: 0,
        };
      }
      return team.tianjiLocks[g.id];
    });
}
function open(team, client, data, broadcast) {
  const gear = B.gear[data.gearId];
  if (
    !team?.entered || team.copyType!==4 ||
    gear?.type !== 6 ||
    client.scene !== gear.map ||
    !Number.isInteger(data.keyHole) ||
    data.keyHole < 1 ||
    data.keyHole > 9 ||
    (team.tianjiOperator && team.tianjiOperator !== client.roleID)
  ) {
    client.send("OpenTianJiKeyHoleRes", { error: 1 });
    return;
  }
  const row = rows(team).find((r) => r.gearId === gear.id),
    lock = B.Tianjilock[row.lockId];
  if (row.status !== 0 || row.leftTimes <= 0) {
    client.send("OpenTianJiKeyHoleRes", { error: 1 });
    return;
  }
  team.tianjiOperator = client.roleID;
  team.tianjiCurrentGear = gear.id;
  if (
    ![...row.openedRightKeyHole, ...row.openedWrongKeyHole].includes(
      data.keyHole,
    )
  ) {
    (lock.Keyhole.includes(data.keyHole)
      ? row.openedRightKeyHole
      : row.openedWrongKeyHole
    ).push(data.keyHole);
    row.leftTimes--;
  }
  if (row.openedRightKeyHole.length === lock.Keyhole.length) {
    row.status = 1;
    const events = gear.parameter.filter(
      (id) => B.Tianjilockevent[id] && id !== 5,
    );
    row.eventID = events[crypto.randomInt(events.length)];
    // The native scene only shows a walker when an event points to it.
    // Four successful non-combat rolls would otherwise seal the canyon.
    if (team.shengyuanHell && !team.gears.includes(13835) &&
        rows(team).every(lock => lock.status === 1 && lock.eventID !== 4))
      row.eventID = 4;
    row.triggerID = B.Tianjilockevent[row.eventID].eventopen;
    if (!team.gears.includes(gear.id)) team.gears.push(gear.id);
  } else if (row.leftTimes === 0) {
    row.status = 2;
    row.eventID = 5;
    row.triggerID = B.Tianjilockevent[5].eventopen;
  }
  if (row.status !== 0) team.tianjiOperator = 0;
  client.send("OpenTianJiKeyHoleRes", { error: 0 });
  broadcast(team, "TianJiLockDataUpdate", {
    currentGearId: row.status ? 0 : gear.id,
    operatorId: team.tianjiOperator,
    operatorName: team.tianjiOperator
      ? require("./store.cjs").withRole(
          client.roleID,
          () => require('./realms.cjs').roleLabel(require("./store.cjs").get()),
        )
      : "",
    tianJiLock: row,
  });
}
function finish(team, npcID, broadcast) {
  for (const row of rows(team)) {
    const event = B.Tianjilockevent[row.eventID];
    if (!event || event.Count !== npcID) continue;
    row.status = 1;
    row.eventID = 0;
    row.triggerID = event.eventfinish;
    if (!team.gears.includes(row.gearId)) team.gears.push(row.gearId);
    team.tianjiOperator = 0;
    broadcast(team, "TianJiLockDataUpdate", {
      currentGearId: 0,
      operatorId: 0,
      operatorName: "",
      tianJiLock: row,
    });
  }
}
function skip(team, client, gear, broadcast) {
  if (!team?.entered || client.scene !== gear.map) return false;
  const row = rows(team).find((r) => r.gearId === gear.id);
  if (!row) return false;
  row.status = 1; row.leftTimes = 0; row.eventID = 0;
  row.triggerID = B.gear[gear.id].tips1;
  if (!team.gears.includes(gear.id)) team.gears.push(gear.id);
  team.tianjiOperator = 0;
  // Skipping the puzzle still requires defeating the original two walkers.
  if (!team.killed.some((id) => [13020, 13064].includes(id))) {
    row.eventID = 4; row.triggerID = B.Tianjilockevent[4].eventopen;
  }
  broadcast(team, "TianJiLockDataUpdate", { currentGearId: 0, operatorId: 0, operatorName: "", tianJiLock: row });
  return true;
}
module.exports = { rows, open, finish, skip };
