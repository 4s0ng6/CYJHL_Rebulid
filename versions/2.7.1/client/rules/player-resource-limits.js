(function (root) {
  'use strict';
  const maximum = Object.freeze({experience: 10_000_000_000, potentials: 1_500_000_000, coins: 1_500_000_000});
  const indices = {experience: 18, potentials: 34, coins: 35};
  const bounded = (value, limit) => Number.isFinite(value) && value > limit ? limit : value;

  function apply(role) {
    let changed = false;
    for (const [key, index] of Object.entries(indices)) {
      const value = role.baseValueAy[index];
      const capped = bounded(value, maximum[key]);
      if (!Object.is(value, capped)) {
        role.baseValueAy[index] = capped;
        changed = true;
      }
    }
    return changed;
  }

  // These three native world balances are writable data properties. Bind only
  // the world role and its entity; exploration and replay actors own their data.
  function bind(target, key, limit) {
    const field = Object.getOwnPropertyDescriptor(target, key);
    if (!field || !('value' in field)) return;
    let balance = bounded(field.value, limit);
    Object.defineProperty(target, key, {
      configurable: true, enumerable: field.enumerable,
      get() { return balance; },
      set(value) { balance = bounded(value, limit); },
    });
  }
  function bindWorld(base, entity) {
    bind(base, 'coins', maximum.coins);
    bind(base, 'potentials', maximum.potentials);
    if (entity) bind(entity, 'exp', maximum.experience);
  }

  const api = Object.freeze({maximum, apply, bindWorld});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MaplePlayerResourceLimits = api;
})(globalThis);
