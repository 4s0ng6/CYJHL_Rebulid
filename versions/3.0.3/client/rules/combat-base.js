// Both rule sets use the same mana transfer in inner fusion.
(function (root) {
  'use strict';
  const VERSION = 'base-fusion-v3';
  function assertReplayVersion(version) {
    if (version !== VERSION) throw Error('录像计算版本不受支持，请使用当前规则生成的录像');
  }
  function withReplayVersion(req, version, run) {
    assertReplayVersion(version);
    return runSync(run);
  }
  function runSync(run) {
    if (Object.prototype.toString.call(run) === '[object AsyncFunction]') throw Error('回放只支持同步操作');
    const result = run();
    if (typeof result?.then === 'function') throw Error('回放不能跨越异步操作');
    return result;
  }

  // Spell95 folds the target's degree. Native recovery folds the receiver's
  // degree and healing resistance. Transfer only the amount both can settle.
  function transferMana(source, target, amount, ratio) {
    if (source.isDead || source.consumeMpSate || source.hasEffectType(238)) return;
    const targetAdjusted = Math.floor(Math.floor(amount * ratio / 100) / (1 + target.getCurAutoValue()));
    const suppression = 1 - Math.min(100, source.mpHealResist.finalValue) / 100;
    const recovered = Math.floor(targetAdjusted * suppression / (1 + source.getCurAutoValue()));
    const transfer = Math.max(0, Math.min(recovered, Math.floor(target.mp.remaining), Math.floor(source.mp.limit - source.mp.remaining)));
    if (transfer > 0) { target.mp.remaining -= transfer; source.mp.remaining += transfer; }
  }

  const api = Object.freeze({VERSION, assertReplayVersion, withReplayVersion, runSync, transferMana});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MapleCombatBase = api;
})(globalThis);
