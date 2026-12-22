// One shared turn queue, ordered by the runtime's agility rule.
const won = require("./group-victory.cjs");
module.exports = function finishRound(g, commands, adapt, items) {
  const queue=require('./group-queue.cjs');
  // Fast NPCs still lead the agility order, after the shared choices close.
  if(g.teamEncounter&&!g.roundReleased)return;
  g.turnOrder ||= require("./group-status.cjs").order(g);
  let advanced = false;
  for (;;) {
    if (g.transition || won(g) || Object.entries(g.players).every(([id,p]) => p.isDead || g.escaped.has(id))) return;
    const key = g.turnOrder.find(key => {
      if (g.acted.has(key)) return false;
      const entity = g.players[key] || g.enemies[key]?.entity || Object.values(g.partners).find(p=>p?.key===key && p.active)?.entity;
      return entity && !entity.isDead && entity.hp.remaining > 0 && !g.escaped.has(key.split("#")[0]);
    });
    if (!key) {
      if (g.shengyuanHell) require('./shengyuan-guards.cjs').endRound(g,items);
      g.round++; g.acted.clear();
      if(g.teamEncounter){queue.reset(g);g.turnOrder=null;return;}
      g.turnOrder = require("./group-status.cjs").order(g);
      if (advanced) return;
      advanced = true;
      continue;
    }
    if (g.players[key]) {
      if(!queue.run(g,commands,adapt,items,key))return;
      g.acted.add(key);
      if(require('./group-phases.cjs').check(g))return;
      continue;
    }
    const companion = Object.values(g.partners).find(p => p?.key===key);
    const enemy = g.enemies[key];
    let target, bs, actor;
    if (companion || enemy?.friendly) {
      target = Object.values(g.enemies).find(n=>!n.friendly && !n.entity.isDead && n.entity.hp.remaining>0);
      if (!target) return;
      actor=companion?companion.entity:enemy.entity;
      bs=companion?companion.battles[target.key]:require('../battle-runtime.cjs').pair(g.templates[Object.keys(g.players)[0]],actor,target.entity);
    } else if (enemy) {
      const living=Object.entries(g.players).filter(([id,p])=>!p.isDead&&p.hp.remaining>0&&!g.escaped.has(id));
      if (!living.length) return;
      const priority=g.shengyuanHell && require('./shengyuan-encounters.cjs').target(enemy.entity,g);
      const [id, victim]=living.find(([id])=>id===priority)||living[(g.round-1)%living.length];
      bs=g.units[id][key]; target={...enemy,entity:victim}; actor=enemy.entity;
    } else { g.acted.add(key); continue; }
    commands.prepare(bs,actor,target.entity,g);
    if(actor.localDummy)commands.pass(bs);else actor.action();
    require("./group-status.cjs").notifyDeaths(g);
    if (!bs.actions.length) commands.pass(bs);
    items.push(...adapt(bs,enemy || target));
    g.acted.add(key);
    if (require("./group-phases.cjs").check(g)) return;
  }
};
