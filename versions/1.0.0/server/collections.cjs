const X = require("./config/extended.json").tables,
  L = require("./config/skills-extra.json").text;
const rejected = /测试|废案|未开放|暂未|占位|test|debug/i;
function text(id) {
  return String(L[id] || "").trim();
}
const titles = Object.values(X.player_title).filter(
  (t) =>
    [1, 2, 3].includes(t.page) &&
    text(t.name) &&
    text(t.description) &&
    !rejected.test(text(t.name) + " " + text(t.description)),
);
const titleIDs = new Set(titles.map((t) => t.id));
function excluded(item) {
  if (!item || item.Type !== 1) return false;
  const words = text(item.Name) + " " + text(item.Description);
  return (
    item.ID >= 900000 ||
    !text(item.Name) ||
    !text(item.Description) ||
    /福地专属|琅嬛福地|测试|废案|暂未开放|未开放|占位|test|debug/i.test(words)
  );
}
module.exports = { titles, titleIDs, excluded };
