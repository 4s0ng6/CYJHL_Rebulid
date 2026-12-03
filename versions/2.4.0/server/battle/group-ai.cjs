const B = require("../config/battle-config.json").tables;
function matches(expression, npc, group) {
  if (!expression || expression === "0") return true;
  return String(expression)
    .split("|")
    .some((or) =>
      or.split(",").every((part) => {
        const [type, a, b] = part.split(":").map(Number),
          players = [...Object.values(group.enemies).filter(n=>n.friendly&&!n.entity.isDead).map(n=>n.entity),...Object.entries(group.players)
            .filter(([id, p]) => !p.isDead && !group.escaped.has(id))
            .map(([, p]) => p)],
          allies = Object.values(group.enemies)
            .filter(n=>!n.friendly)
            .map((n) => n.entity)
            .filter((n) => !n.isDead);
        switch (type) {
          case 0:
            return true;
          case 1:
            return (npc.hp.remaining / npc.hp.finalValue) * 100 <= b;
          case 2:
            return (npc.hp.remaining / npc.hp.finalValue) * 100 > b;
          case 3:
            return players.some(
              (p) => (p.hp.remaining / p.hp.finalValue) * 100 <= b,
            );
          case 4:
            return B.buff[a]
              ? players.some((p) => p.getStNumLayers(a) >= b)
              : players.some(
                  (p) => (p.hp.remaining / p.hp.finalValue) * 100 > b,
                );
          case 5:
            return (npc.mp.remaining / npc.mp.limit) * 100 <= a;
          case 6:
            return !!npc.hasEffectID(a);
          case 7:
            return players.some((p) => p.hasEffectID(a));
          case 8:
            return group.round - 1 >= a;
          case 13:
            return npc.getStNumLayers(a) >= b;
          case 14:
          case 16:
            return players.some((p) => p.getStNumLayers(a) >= b);
          case 17:
            return Object.values(group.enemies).some(n=>n.id===a&&!n.entity.isDead&&n.entity.hp.remaining>0)===!!b;
          case 19:
            return allies.some((p) => p.getStNumLayers(a) >= b);
          default:
            return false;
        }
      }),
    );
}
function install(npc, group) {
  const original = npc.action;
  npc.action = function () {
    const ids = this._ais;
    this._ais = (ids || []).filter((id) =>
      matches(B.ai[id]?.condition2, this, group),
    );
    const alive=[...Object.values(group.enemies).filter(n=>n.friendly&&!n.entity.isDead&&n.entity.hp.remaining>0).map(n=>n.entity),...Object.entries(group.players).filter(([id,e])=>!e.isDead&&e.hp.remaining>0&&!group.escaped.has(id)).map(([,e])=>e)];
    const marked=this._ais.map(id=>B.ai[id]).find(ai=>ai.event===1&&!this.aiCdDic[ai.ID]&&this.getSkill(ai.data2)&&this.getCurrentUltimateSkills().includes(ai.data2)&&this.isMpAvailable(ai.data2)&&this.isUltimateSkillAvailable(ai.data2)&&/^(4|9):\d+:\d+/.test(ai.condition3));
    if(marked){const alternatives=String(marked.condition3).split('|').map(s=>s.split(':').map(Number));const target=alive.find(e=>alternatives.some(([,buff,layers])=>layers>0?e.getStNumLayers(buff)>=layers:!e.hasEffectID(buff)));if(target){require('./group-actions.cjs').prepare(this.battleSystem,this,target,group);}}
    if(this.oneOnOneTarget&&!this.oneOnOneTarget.isDead)require('./group-actions.cjs').prepare(this.battleSystem,this,this.oneOnOneTarget,group);
    try {
      const suicide = this._ais.find(
        (id) => B.ai[id]?.event === 5 && !(this.aiCdDic[id] > 0),
      );
      if (suicide && !this.isFrozen) {
        this.hp.remaining = 0;
        this.isDead = true;
        this.battleSystem.actions.push({
          type: 7,
          bID: this.battleID,
          pstatus: require("../original.cjs")
            .originalRequire("BattleInfoRecorder")
            .getStatus(this.battleSystem.entityA, this.battleSystem.entityB),
        });
        require("./group-actions.cjs").pass(this.battleSystem);
        require("./group-status.cjs").notifyDeaths(group);
        return;
      }
      return original.call(this);
    } finally {
      this._ais = ids;
    }
  };
}
module.exports = { matches, install };
