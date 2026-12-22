const B = require("./config/battle-config.json").tables,
  crypto = require("crypto");
// Map 40042 uses 80px tiles and 53 rows in the original TMX.
function gridPosition(id) {
  const [x, y] = B.element_map[id].coordinates;
  return [80 * x + 40, 4240 - (80 * y + 40)];
}
function fly(team, client, position, broadcast) {
  [client.x, client.y] = position;
  broadcast(team, "FlyMapNotify", {
    RoleId: client.roleID, MapPosX: client.x, MapPosY: client.y,
  });
}
function obstacles(state) {
  const way = B.element_way[state.ElementWayId];
  let event = 0;
  for (let i = 1; i <= 3; i++) if (way["event" + i] <= state.CheckIndex + 1) event = i;
  return event ? way["event" + event + "_Roadblock"].map((PosIndex, j) => ({
    Id: 13068 + ((event + j - 1) % 5), PosIndex,
  })).filter(o => state.GearList.find(g => B.gear[g.Id].parameter[0] === o.Id)?.Status !== 2) : [];
}
function data(team) {
  return (team.fiveElements ||= {
    CheckIndex: -1,
    FiveLinesDiagramOperatorId: 0,
    ElementWayId: 0,
    GearList: Object.values(B.gear)
      .filter((g) => g.type === 7 && g.map === 40042)
      .map((g) => ({ Id: g.id, TypeId: g.id, Status: 0 })),
    ObstacleList: [],
    FiveLinesDiagramFinishedBossID:0,
  });
}
function handle(team, client, name, p, broadcast) {
  if (
    ![
      "OpenFiveLinesDiagramReq",
      "UploadPathSegmentReq",
      "GearStatusSetReq",
    ].includes(name)
  )
    return false;
  const response = name.replace(/Req$/, "Res");
  if (!team?.entered || team.copyType !== 4 || client.scene !== 40042) {
    client.send(response, { error: 1 });
    return true;
  }
  const state = data(team);
  if (name === "OpenFiveLinesDiagramReq") {
    if (
      state.FiveLinesDiagramOperatorId ||
      state.FiveLinesDiagramFinishedBossID
    ) {
      client.send(response, { error: 1 });
      return true;
    }
    state.FiveLinesDiagramOperatorId = client.roleID;
    state.ElementWayId = Number(
      Object.keys(B.element_way)[
        crypto.randomInt(Object.keys(B.element_way).length)
      ],
    );
    state.returnPosition = [client.x, client.y];
    state.CheckIndex = 0;
    state.ObstacleList = [];
    state.GearList.forEach((g) => (g.Status = 1));
    client.send(response, { error: 0 });
    broadcast(team, "UpdateGearsStatus", { GearList: state.GearList });
    broadcast(team, "FiveLinesDiagramPathGenerate", state);
    fly(team, client, gridPosition(B.element_way[state.ElementWayId].way[0]), broadcast);
    return true;
  }
  if (!state.FiveLinesDiagramOperatorId) {
    client.send(response, { error: 1 });
    return true;
  }
  if (name === "GearStatusSetReq") {
    const gear = state.GearList.find((g) => g.Id === Number(p.Id));
    if (!gear || ![1, 2].includes(p.Status)) {
      client.send(response, { error: 1 });
      return true;
    }
    gear.Status = p.Status;
    state.ObstacleList = obstacles(state);
    broadcast(team, "FiveLinesDiagramObstacleAppear", {
      ObstacleList: state.ObstacleList,
    });
    client.send(response, { error: 0, ...gear });
    broadcast(team, "UpdateGearsStatus", { GearList: state.GearList });
    return true;
  }
  // The original client uploads an element_map grid ID, not its array offset.
  if(state.FiveLinesDiagramOperatorId!==client.roleID){
    client.send(response,{error:1});
    return true;
  }
  const way = B.element_way[state.ElementWayId],
    index = way.way.indexOf(Number(p.index)),
    position = B.element_map[way.way[index]]?.coordinates;
  const valid =
    Number.isInteger(index) &&
    index >= 0 &&
    (index === state.CheckIndex || index === state.CheckIndex + 1) &&
    position &&
    !state.ObstacleList.some((o) => o.PosIndex === way.way[index]);
  if (!valid) {
    state.FiveLinesDiagramOperatorId = 0;
    state.ElementWayId = 0;
    state.CheckIndex = -1;
    state.ObstacleList = [];
    state.GearList.forEach((g) => (g.Status = 0));
    client.send(response, { error: 1 });
    broadcast(team, "ResetObsAndGear", { ResetType: 0 });
    if (state.returnPosition) fly(team, client, state.returnPosition, broadcast);
    return true;
  }
  state.CheckIndex = index;
  [client.x, client.y] = gridPosition(way.way[index]);
  client.send(response, { error: 0 });
  broadcast(team, "MoveMapNotify", {
    roleId: client.roleID, toPosX: client.x, toPosY: client.y,
    moveSpeed: p.MoveSpeed, passBackValue: p.PassBackValue,
  });
  for (let i = 1; i <= 3; i++)
    if (way["event" + i] === index + 1) {
      state.ObstacleList = obstacles(state);
      broadcast(team, "FiveLinesDiagramObstacleAppear", {
        ObstacleList: state.ObstacleList,
      });
    }
  if (index === way.way.length - 1) {
    state.FiveLinesDiagramFinishedBossID = 13022;
    state.FiveLinesDiagramOperatorId = 0;
    state.ObstacleList = [];
    broadcast(team, "FiveLinesDiagramObstacleAppear", { ObstacleList: [] });
    broadcast(team, "FiveLinesDiagramFinishNotify", { FinishedBossId: 13022 });
    if (state.returnPosition) fly(team, client, state.returnPosition, broadcast);
  }
  return true;
}
module.exports = { data, handle };
