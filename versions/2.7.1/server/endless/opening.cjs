const {randomInt} = require('node:crypto');
const {tables,skillsExtra:{text}} = require('../effective-config.cjs');
const {season} = require('../exploration/config.cjs');
const arts = require('./skills.cjs');
const {openingStar} = require('../../client/rules/endless-cycle.js');

// The latest available entry for each career carries its current abilities.
const careers = [...new Map(Object.values(tables.rogue_career)
  .filter(row => row.season.some(n => n <= season))
  .map(row => [row.name,row.id])).values()];
const pools = new Map();
for (const book of Object.values(arts.catalogue)) {
  if (book.star !== openingStar || book.type < 4 || book.type > 9) continue;
  if (!pools.has(book.type)) pools.set(book.type,[]);
  pools.get(book.type).push(book.id);
}
function draw() {
  const types = [...pools.keys()];
  return Array.from({length:3},() => {
    const [type] = types.splice(randomInt(types.length),1);
    const books = pools.get(type);
    return books[randomInt(books.length)];
  });
}
function valid(ids) {
  return Array.isArray(ids) && ids.length === 3 && ids.every(id =>
    pools.get(arts.catalogue[id]?.type)?.includes(id)) &&
    new Set(ids.map(id => arts.catalogue[id].type)).size === 3;
}
function view(ids) {
  return {books:ids.map(id => arts.book(id)),careers:careers.map(id => ({id,name:text[tables.rogue_career[id].name]}))};
}
module.exports = {draw,valid,view,careers};
