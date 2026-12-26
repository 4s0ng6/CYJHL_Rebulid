// The native book UI reads skill[0], while learning grants every skill in
// the book. When it also grants a replacement, use the same art as equipment.
(function (root) {
  function view(book, skills, books) {
    const first = book.skill[0], replacement = skills[first]?.Replace;
    if (!replacement || !book.skill.includes(replacement)) return book;
    // CFMgr.getRogueSkillSeason indexes gates by the leading art of a book.
    const gate = Object.values(books).find(row => row.skill[0] === replacement && row.skill_open > 0);
    return {
      ...book,
      skill: [replacement, ...book.skill.filter(id => id !== replacement)],
      skill_open: gate?.skill_open ?? 0,
    };
  }
  // Original Rogue_trunk.valuables: 1 = treasure, 2 = book. A zero
  // weight excludes that pool even when the other one runs out of items.
  function chestWeights(text) {
    if (typeof text!=='string' || !/^[12],\d+(?:\|[12],\d+)?$/.test(text)) return null;
    const rows = text.split('|').map(pair=>pair.split(',').map(Number));
    if (rows.length===2 && rows[0][0]===rows[1][0]) return null;
    const total = rows.reduce((sum,[,n])=>sum+n,0);
    return total>0 && total<2**48 ? rows.filter(([,n])=>n>0) : null;
  }
  const rules = Object.freeze({view,chestWeights});
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleRogueBooks = rules;
})(globalThis);
