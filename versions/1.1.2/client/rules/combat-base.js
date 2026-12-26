(function (root) {
  'use strict';
  const VERSION = 'offline-native-1.1.2';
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

  const api = Object.freeze({VERSION, assertReplayVersion, withReplayVersion, runSync});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MapleCombatBase = api;
})(globalThis);
