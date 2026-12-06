const {randomInt} = require('node:crypto');
const {pick} = require('../exploration/config.cjs');
const rules = require('../../client/rules/endless-cycle.js');
const nodes = require('./nodes.cjs');

function layer(run, floor) {
  if (floor === run.bossFloor) return [nodes.create(floor, 0, 'boss')];
  const difficulty = rules.difficulty((run.bosses || 0) + Number(floor > run.bossFloor));
  return Array.from({length:randomInt(1,4)}, (_,slot) => nodes.create(floor, slot,
    floor === 1 ? 'fight' : pick(nodes.ordinaryKinds), difficulty));
}
// A monotone walk through the two ordered rows covers every node on both
// sides. Equal endpoints may fan out or merge, while distinct edges never cross.
function connect(from, to) {
  let a = 0, b = 0;
  for (;;) {
    from[a].next.push(to[b].id);
    const right = a + 1 < from.length, up = b + 1 < to.length;
    if (!right && !up) return;
    const step = right && up ? randomInt(3) : right ? 0 : 1;
    if (step !== 1) a++;
    if (step !== 0) b++;
  }
}
function start(run) {
  run.bossFloor = nodes.nextBoss(0);
  run.baseNpcID = pick(nodes.teachingNPCs);
  run.nodes = layer(run, 1);
  run.reachable = run.nodes.map(n => n.id);
  run.preview = layer(run, 2);
  connect(run.nodes, run.preview);
  appendPreview(run);
}
function appendPreview(run) {
  run.afterPreview = layer(run,run.floor+2);
  connect(run.preview,run.afterPreview);
}
function advance(run, previous) {
  run.floor++;
  run.nodes = run.preview;
  run.reachable = previous.next;
  run.preview = run.afterPreview;
  appendPreview(run);
  run.selectedID = null;
  run.phase = 'map';
}
module.exports = {pick, start, advance, connect, appendPreview, nextBoss:nodes.nextBoss, firstChest:nodes.firstChest, teachingNPCs:nodes.teachingNPCs,
  guardPools:nodes.guardPools, eventPools:nodes.eventPools};
