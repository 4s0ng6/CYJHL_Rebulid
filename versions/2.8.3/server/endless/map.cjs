const {randomInt} = require('node:crypto');
const {pick} = require('../exploration/config.cjs');
const rules = require('../../client/rules/endless-cycle.js');
const nodes = require('./nodes.cjs');
const rows = rules.routeRows;

function layer(run, floor, previous=[]) {
  if (floor === run.bossFloor) return [nodes.create(floor, 0, 'boss',undefined,run)];
  const difficulty = rules.difficulty((run.bosses || 0) + Number(floor > run.bossFloor));
  const visit=nodes.visitAfterBoss(run,floor);
  const rooms=[], count=randomInt(visit ? 2 : 1,4);
  if (visit) rooms.push(nodes.create(floor,0,'event',difficulty,run,previous,visit));
  for (let slot=rooms.length; slot<count; slot++) {
    const choices=nodes.ordinaryKinds.filter(k=>!rooms.some(r=>r.kind===k));
    const kind=floor===1 ? 'fight' : pick(choices);
    rooms.push(nodes.create(floor,slot,kind,difficulty,run,[...rooms,...previous]));
  }
  // The first two wins unlock new equipment tiers. Generate the merchant
  // when the next layer first enters preview, before any routes are drawn.
  if (run.bosses<2 && floor===run.bossFloor+1 && !rooms.some(r=>r.kind==='shop'))
    rooms[rooms.length-1]=nodes.create(floor,rooms.length-1,'shop',difficulty);
  return rooms;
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
  fillPreviews(run);
}
// Only join a new tail to the persisted graph. In particular, the old last
// row keeps its rooms, and every edge between previously visible rows survives.
function fillPreviews(run) {
  for (let offset = 1; offset < rows.length; offset++) {
    const key = rows[offset];
    if (Object.hasOwn(run,key)) continue;
    run[key] = layer(run,run.floor+offset,run[rows[offset-1]]);
    connect(run[rows[offset-1]],run[key]);
  }
}
function valid(run) {
  if (!Number.isSafeInteger(run.bossFloor) || run.bossFloor < run.floor) return false;
  // Only a missing suffix is a legacy route. A gap or a damaged row
  // must never cause a previously revealed part of the map to reroll.
  const length = rows.filter(key=>Object.hasOwn(run,key)).length;
  if (length<2) return false;
  for (let i = 0; i < length; i++) {
    const row = run[rows[i]], floor = run.floor+i;
    if (!Array.isArray(row) || row.length < 1 || row.length > 3 ||
        !row.every((node,slot) => nodes.valid(node) && node.id === floor+'-'+(slot+1))) return false;
    if (floor === run.bossFloor) {
      if (row.length !== 1 || row[0].kind !== 'boss') return false;
    } else if (row.some(node => node.kind === 'boss')) {
      // On victory the next boss is scheduled before this floor's chests are claimed.
      if (i !== 0 || row.length !== 1 || !['reward','cleared'].includes(run.phase)) return false;
    }
    if (i > 0) {
      const ids = new Set(row.map(node => node.id)), reached = new Set();
      for (const {next} of run[rows[i-1]]) {
        if (!next.length || new Set(next).size !== next.length || next.some(id => !ids.has(id))) return false;
        for (const id of next) reached.add(id);
      }
      if (reached.size !== ids.size) return false;
    }
  }
  const reachable = run.reachable;
  return run[rows[length-1]].every(node => !node.next.length) &&
    Array.isArray(reachable) && reachable.length > 0 && new Set(reachable).size === reachable.length &&
    reachable.every(id => run.nodes.some(node => node.id === id));
}
function advance(run, previous) {
  run.floor++;
  run.reachable = previous.next;
  for (let i=1;i<rows.length;i++) run[rows[i-1]]=run[rows[i]];
  delete run[rows.at(-1)];
  fillPreviews(run);
  run.selectedID = null;
  run.phase = 'map';
}
module.exports = {pick, start, advance, connect, fillPreviews, valid, nextBoss:nodes.nextBoss, firstChest:nodes.firstChest, teachingNPCs:nodes.teachingNPCs,
  guardPools:nodes.guardPools, eventPools:nodes.eventPools};
