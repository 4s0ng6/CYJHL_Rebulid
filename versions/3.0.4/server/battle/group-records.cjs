// Adapt original combat records to the original multiplayer animation format.
const B = require("../config/battle-config.json").tables;
function animations(g, records) {
  const key = (id) =>
    String(id) === String(g.recordNpcID || g.npcID)
      ? g.recordNpcKey || "npc" + g.npcID
      : Object.values(g.enemies || {}).find((n) => String(n.id) === String(id))
          ?.key || String(id);
  const status = (s, id) => {
    const a = String(s.aID) === String(id),
      v = s.playerInfos;
    return a ? [v[0], v[1], v[6], v[8]] : [v[3], v[4], v[7], v[9]];
  };
  const buffs = g.animationBuffs || {},
    meta = () => ({
      r: (g.actionRound || g.round || 1) - 1,
      scene: [],
      dotInfos: [],
      eventInfos: [],
    });
  const effects = (s) => {
    const out = [];
    for (const [i, id] of [s.aID, s.bID].entries()) {
      const actor = key(id),
        next = new Map(
          [...(s.buffs?.[i] || []), ...(s.buffs?.[i + 2] || [])].map((b) => [
            b.id,
            b.ovrlp || 1,
          ]),
        ),
        old = buffs[actor] || new Map();
      for (const [id, count] of next)
        for (let n = old.get(id) || 0; n < count; n++)
          out.push([1, id, 0, actor]);
      for (const [id, count] of old)
        for (let n = next.get(id) || 0; n < count; n++)
          out.push([0, id, 0, actor]);
      buffs[actor] = next;
    }
    return out;
  };
  const out = [];
  for (const r of records) {
    const b = r.btInfo,
      s = b?.startStatus || r.fStatus || r.pstatus;
    if (!s?.playerInfos) continue;
    const endStatus = r.fStatus || s,
      ef = effects(endStatus),
      final = [
        [key(endStatus.aID), ...status(endStatus, endStatus.aID)],
        [key(endStatus.bID), ...status(endStatus, endStatus.bID)],
      ];
    if (r.type === 1 && b && B.feat[b.featID]) {
      const targets = (b.hits || []).map((h) => {
        const end = h.endStatus || h.startStatus || s,
          target = h.target || b.target;
        return [
          h.targetKey || key(target),
          [h.dodged ? 0 : h.parry ? 1 : h.resolved ? 4 : h.transfer ? 5 : 2, 0],
          0,
          null,
          h.guardStatus || status(end, target),
          status(end, b.performer),
          0,
          Math.max(0, Number(h.dmg) || 0),
          h.pulse || 0,
          ...(h.combo ? [h.combo] : []),
        ];
      });
      const feat = B.feat[b.featID];
      if (feat.NoHurt && !targets.length) {
        // A debuff can have no damage row (e.g. item 9004). Keep its
        // selected rival, while ally protection carries an explicit snapshot.
        const ally = b.allyStatus;
        const recipient = ally?.bID ??
          (feat.Target === 2 && feat.MTargetType === 1 ? b.target : null) ?? b.performer;
        if (ally) ef.push(...effects(ally));
        targets.push([key(recipient),[2,0],0,null,status(ally || endStatus,recipient),status(endStatus,b.performer),0,0,0]);
      }
      const formation = b.formation || feat.MTargetType || 1,
        pulses = new Map();
      for (const [i, target] of targets.entries()) {
        const pulse =
          b.fullArea || [1, 7, 8, 10, 24].includes(formation)
            ? 0
            : b.hits[i]?.pulse || 0;
        if (!pulses.has(pulse)) pulses.set(pulse, []);
        pulses.get(pulse).push(target);
      }
      let pulseIndex = 0;
      if (!pulses.size) pulses.set(0, []);
      for (const [pulse, rows] of pulses)
        out.push([
          1,
          meta(),
          ++pulseIndex === pulses.size ? ef : [],
          key(b.performer),
          [
            b.skillID,
            b.featID,
            {
              sn: 1,
              formation,
              segments: formation === 1 && rows.length > 1,
              ...(b.separateCuts ? {separateCuts: true} : {}),
              ...(b.skillID === 2085 ? {impacts: 2} : {}),
              hitSequence: formation === 24 && !b.fullArea,
              areaSequence: !!b.fullArea,
            },
            status(
              b.hits.find((h) => (h.pulse || 0) === pulse)?.startStatus || s,
              b.performer,
            ),
            rows,
            [],
          ],
          pulseIndex === 1 ? r.itemid || 0 : 0,
          null,
        ]);
      for (const [id, ...v] of final)
        out.push([6, meta(), [], id, v, { silent: targets.length > 0 }]);
      for (const hit of b.hits || [])
        for (const splash of hit.splashes || [])
          out.push([6, meta(), [], splash.key, splash.status]);
    } else if (r.type === 2 && r.itemid) {
      // Skill items already produce a type-1 action tagged with the item ID.
      // Only the ordinary potion record belongs to UseItemAction.
      const recipient = r.recipient ?? r.bID, [hp, limit, mp] = status(s, recipient);
      out.push([3, meta(), ef, key(r.bID), key(recipient), r.itemid, hp, limit, [], mp]);
    } else if (r.type === 7) {
      out.push([7, meta(), ef, [key(r.bID)]]);
    } else if (r.type === 3) {
      const v = status(s, r.bID);
      out.push([2, meta(), ef, key(r.bID), v[0], v[2], final]);
    } else
      for (const [i, [id, ...v]] of final.entries())
        out.push([6, meta(), i === 0 ? ef : [], id, v]);
  }
  return out;
}
module.exports = animations;
