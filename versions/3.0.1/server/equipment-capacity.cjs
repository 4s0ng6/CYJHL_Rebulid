const items = require("./config/tables.json").item;
const capacity = require('./edition.cjs').extras?.expandedCapacity() ?? require('./config/constants.json')[60];
function count(role) {
  return Object.entries(role.PlayerEquip).filter(
    ([id, row]) =>
      row[1] > 0 &&
      ![8, 9].includes(items[row[0] === 1 ? id : row[1]]?.EquipType),
  ).length;
}
function validate(before, after) {
  if (count(after) > capacity && count(after) > count(before))
    throw Error("装备背包已满（" + capacity + " 格），请先整理装备");
}
module.exports = { capacity, count, validate };
