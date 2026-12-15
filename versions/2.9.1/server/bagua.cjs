const B = require("./config/battle-config.json").tables,
  store = require("./store.cjs");
function data(team) {
  team.bagua ||= {
    id: require("crypto").randomInt(1, 3),
    status: Array(8).fill(0),
  };
  const cfg = B.eightdiagrams[team.bagua.id];
  return {
    [cfg.id]: {
      mapId: cfg.map,
      gearId: 16798,
      eightDiagramsNpcArr: cfg.formation.map((id, i) => ({
        formationId: id,
        formationIdx: i,
        status: team.bagua.status[i],
      })),
    },
  };
}
function open(team, client, d, broadcast) {
  data(team);
  const cfg = B.eightdiagrams[team.bagua.id],
    index = d.formationIdx,
    valid =
      team.entered && team.copyType===5 &&
      client.scene === cfg.map &&
      d.id === cfg.id &&
      d.mapId === cfg.map &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < 8;
  if (!valid || team.bagua.status[index]) return;
  const costs = cfg.item.split("|").map((s) => s.split(",").map(Number)),
    required = costs[index],
    choice = costs.find(([id, n]) => id === d.itemId && n === d.itemCount);
  if (
    !choice ||
    store.withRole(client.roleID, () => store.get().itemObj[d.itemId] || 0) <
      d.itemCount
  )
    return;
  store.withRole(client.roleID, () =>
    store.update((r) => (r.itemObj[d.itemId] -= d.itemCount)),
  );
  client.send("ItemConsumeNotify", {
    ItemInfoList: [{ ItemId: d.itemId, ItemCount: d.itemCount }],
  });
  const status = Number(d.itemId === required[0]);
  team.bagua.status[index] = status;
  broadcast(team, "EightDiagramsActivateNotify", {
    id: cfg.id,
    mapId: cfg.map,
    formationIdx: index,
    status,
    roleId: client.roleID,
    oldFormationId: cfg.formation[index],
    newFormationId: status ? cfg.formation2[index] : cfg.formation[index],
  });
}
module.exports = { data, open };
