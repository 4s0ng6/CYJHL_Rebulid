(function (root, install) {
  if (typeof module === 'object') module.exports = (req, extras) => install(req,extras,require('../rules/compatibility.js'));
  else root.LocalGame.installTreasures = extras => install(root.__require,extras,root.MapleCompatibility);
})(globalThis, function (req, extras, rules) {
  const cf = req('CFMgr');
  if (cf.localExternalTreasureRules) return;
  cf.localExternalTreasureRules = true;
  const table = cf.getTable, getItem = cf.getItem;
  let items, projectedTreasures;
  function populate() {
    const current = table.call(cf,'item'), treasures = table.call(cf,'rogue_item');
    if (!current?.[4001] || !treasures) return;
    // Only the client parses additional rows into a live table during boot.
    if (typeof window === 'undefined' && current === items && treasures === projectedTreasures) return;
    items = current;
    projectedTreasures = treasures;
    Object.assign(items, rules.worldItems(items,treasures,extras));
  }
  cf.getTable = function(name) {
    if (name === 'item') populate();
    return table.apply(this,arguments);
  };
  cf.getItem = function(id,name) {
    if (name === 'item' && Number(id) >= 9100000) populate();
    return getItem.apply(this,arguments);
  };
  populate();
  if (!extras) return items;
  const utils = req('MadUtils'), create = utils.createPlayerBattleEntity;
  function apply(actor, treasure) {
    if (!actor || actor.localExternalTreasureApplied || !treasure || !Object.keys(treasure).length) return;
    utils.addRogueItem(actor, {treasure, career:0});
    actor.localExternalTreasureSkills = (actor.rogueSkills || []).filter(id => {
      const type = cf.getItem(id,'skill')?.Type1;
      return type >= 5 && type !== 6;
    });
    actor.localExternalTreasureApplied = true;
  }
  utils.createPlayerBattleEntity = function(data) {
    const actor = create.apply(this, arguments);
    apply(actor, data.externalTreasures);
    return actor;
  };
  if (typeof window !== 'undefined') {
    const user = req('UserModel').UserModel, setup = user.setupEntity;
    user.setupEntity = function() {
      const result = setup.apply(this, arguments);
      populate();
      const bag = req('RoleBaseInfo').RoleBaseInfo._itemObj;
      apply(this.entity, extras.ownedTreasures(items, bag, item => item.numbers));
      return result;
    };
  }
  return items;
});
