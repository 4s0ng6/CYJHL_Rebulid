const B = require("../config/battle-config.json").tables;
function gate(formationID) {
  const [hp, npcID, next, nextNpc] = String(
    B.fightarray[formationID]?.afterfight || "0",
  )
    .split(",")
    .map(Number);
  return B.fightarray[next] && npcID
    ? { hp, npcID, formationId: next, nextNpc }
    : null;
}
function bind(bs, g) {
  const next = gate(g.formationId);
  bs.hpPercentage = next ? { [next.npcID]: next.hp } : {};
  for (const n of Object.values(g.enemies)) {
    const transform = transformation(n);
    if (transform) bs.hpPercentage[n.id] = transform.hp;
  }
  bs.transitionID = 0;
}
function transformation(n) {
  for (const id of B.npc[n.id]?.AI || []) {
    const ai = B.ai[id],
      skill = B.skill[ai?.data2];
    if (skill?.summon !== 3 || !String(skill.Summoned).startsWith("2,"))
      continue;
    const match = String(ai.condition2).match(/(?:^|[|,])1:1:(\d+)(?:$|[|,])/);
    if (match)
      return {
        skillID: skill.ID,
        hp: Math.max(
          1,
          Math.ceil((n.entity.hp.finalValue * Number(match[1])) / 100),
        ),
      };
  }
  return null;
}
function summon(g, actor, skillID) {
  if (g.transition) return false;
  // Keep the hell palace on its opening board, even for a copied summon.
  if (g.shengyuanHell && g.npcID === 13032 && [1782,1718,1720].includes(skillID)) return false;
  const cfg = B.skill[skillID],
    source = Object.values(g.enemies).find((n) => n.entity === actor);
  if (source && cfg?.summon === 4) {
    const boss = g.benchedBosses?.[source.summonedBy];
    if (!boss) return false;
    delete g.benchedBosses[boss.key];
    g.transition = {
      formationId: g.formationId,
      roster: [...Object.values(g.enemies).filter(n => !n.decoy || n.summonedBy !== boss.key), boss],
      sourceKey:source.key,
      skillID,
      requiredNPCs: g.requiredNPCs,
    };
    return true;
  }
  if (!source || ![1, 2, 3].includes(cfg?.summon)) return false;
  const parts = String(cfg.Summoned)
    .split("|")
    .map((s) => s.split(",").map(Number));
  const clones=parts[0][0]===1;
  if (parts[0][0] !== 2&&!clones) return false;
  const retreat=clones||(cfg.summon===2&&parts[0][1]===2);
  if(retreat)(g.benchedBosses||={})[source.key]=source;
  const roster = Object.values(g.enemies).filter(
    (n) =>
      n.entity.hp.remaining > 0 &&
      !n.entity.isDead &&
      ((cfg.summon !== 3 && !retreat) || n !== source),
  );
  const sameSide = n => !!n.friendly === !!source.friendly;
  let added = 0;
  for (const [count, id] of (clones?[[parts[1]?.[0]||1,source.id]]:parts.slice(1))) {
    if (!B.npc[id]) continue;
    for (let i = 0; i < count && roster.filter(sameSide).length < 16; i++) {
      const firstRow = source.y * 4,
        slot = Array.from({ length: 16 }, (_, i) => (firstRow + i) % 16).find(
          (i) =>
            !roster.some((n) => sameSide(n) && n.x === i % 4 && n.y === Math.floor(i / 4)),
        );
      let key = "npc" + id,
        suffix = 0;
      while (roster.some((n) => n.key === key) || g.benchedBosses?.[key])
        key = "npc" + id + "#" + ++suffix;
      roster.push({
        key,
        id,
        x: slot % 4,
        y: Math.floor(slot / 4),
        // A transformed boss retains its completion obligation. Iron servants
        // are guards. The native elite formation keeps its own objectives.
        completionRequired:
          (cfg.summon === 3 &&
            source.completionRequired !== false &&
            id !== 13019) || [13035, 13037].includes(id),
        summonedBy: cfg.summon === 3 ? undefined : source.key,
        clone:clones,
        decoy:retreat,
        summonSkillID:skillID,
        friendly:!!source.friendly,
      });
      added++;
    }
  }
  if (!added) return false;
  if (cfg.summon === 3) {
    const successor = roster.find(
      (n) =>
        n !== source &&
        n.completionRequired !== false &&
        parts.slice(1).some(([, id]) => id === n.id),
    );
    if (successor)
      for (const n of roster) {
        if (n.summonedBy === source.key) n.summonedBy = successor.key;
        if (n.completionRequired === false && !n.entity && !n.summonedBy)
          n.summonedBy = successor.key;
      }
  }
  g.transition = {
    formationId: g.formationId,
    roster,
    sourceKey:source.key,
    skillID,
    requiredNPCs:
      cfg.summon === 3
        ? [...new Set(roster.filter((n) => !n.friendly &&
          (g.shengyuanHell ? n.completionRequired !== false : n.id !== 13019)).map((n) => n.id))]
        : g.requiredNPCs,
  };
  return true;
}
function check(g) {
  if (g.transition) return true;
  for(const [key,boss]of Object.entries(g.benchedBosses||{})){
    if(Object.values(g.enemies).some(n=>n.decoy&&n.summonedBy===key&&!n.entity.isDead&&n.entity.hp.remaining>0))continue;
    delete g.benchedBosses[key];
    g.transition={formationId:g.formationId,roster:[...Object.values(g.enemies).filter(n=>!n.decoy||n.summonedBy!==key),boss],requiredNPCs:g.requiredNPCs};
    return true;
  }
  const next = gate(g.formationId);
  if (!next) {
    for (const n of Object.values(g.enemies)) {
      const transform = transformation(n);
      if (transform && n.entity.hp.remaining <= transform.hp)
        return summon(g, n.entity, transform.skillID);
    }
    return false;
  }
  const boss = Object.values(g.enemies).find((n) => n.id === next.npcID);
  if (boss && boss.entity.hp.remaining <= next.hp) {
    g.transition = next;
    return true;
  }
  return false;
}
function resetCooldowns(g) {
  const players=[...Object.values(g.players),...Object.values(g.partners||{}).filter(Boolean).map(p=>p.entity)];
  for(const player of players){
    player.usID2CD={};player._skillCD2Add=[];
    for(const id of player.getCurrentAllSkills())player.checkAdd2Cd(id);
  }
}
module.exports = { gate, bind, check, summon, resetCooldowns };
