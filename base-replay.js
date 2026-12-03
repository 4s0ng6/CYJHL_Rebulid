// A recorded fight must be replayed under the same combat rules as its producer.
(function (root) {
  const VERSION = 'base-combat-v1';
  function assertReplayVersion(version) {
    if (version !== VERSION) throw Error('录像计算规则不同，请使用此规则版本生成的录像');
  }
  function withReplayVersion(req, version, run) {
    assertReplayVersion(version);
    return run();
  }
  const replay = Object.freeze({VERSION, assertReplayVersion, withReplayVersion});
  if (typeof module === 'object' && module.exports) module.exports = replay;
  else root.MapleBaseReplay = replay;
})(globalThis);
