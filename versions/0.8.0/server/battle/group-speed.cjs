const store = require('../store.cjs');
const constants = require('../config/constants.json');

function monthCardEnd(id) {
  return store.withRole(id, () => store.get().monthCardEnd || 0);
}

function maxSpeed(g, now = Date.now()) {
  return constants[monthCardEnd(g.leaderID) > now ? 131 : 130];
}

function state(g) {
  const max = maxSpeed(g);
  const speed = Math.min(g.speed, max);
  if (g.speed !== speed) {
    g.speed = speed;
    g.seq++;
  }
  return {
    speed,
    maxSpeed: max,
    monthCardEndTimes: Object.fromEntries(
      Object.keys(g.players).map(id => [id, monthCardEnd(id)]),
    ),
  };
}

module.exports = { maxSpeed, state };
