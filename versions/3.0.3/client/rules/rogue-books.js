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
  const rules = Object.freeze({view});
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleRogueBooks = rules;
})(globalThis);
