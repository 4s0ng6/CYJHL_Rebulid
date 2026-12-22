// The calculator can report one result for an entire volley. Keep that
// result intact while letting the original Spine events launch each bolt.
export function adaptGroupCast(action, item, req) {
  const [skillID, featID, meta, , rows] = item[4];
  const feat = req('CFMgr').getItem(featID, 'feat');
  if (meta.formation === 11 && feat.NoHurt && feat.Move === 1 && rows.length) {
    // A null grid makes the native AOE mover use Move=6 (blink to center)
    // even for stationary ally casts. Let Move=1 use the actual target.
    action.getTargetGrid = function () {
      const target = this.actorDic[this.targets[0][0]];
      return cc.v2(target.gridX, target.gridY);
    };
  }
  if (meta.formation !== 8 || rows.length !== 1 || !action.playProjectileEffect2 ||
      ![1057, 1405].includes(skillID) || !(feat.AttNum > 1)) return;
  const attack = action.concreteAtk;
  action.concreteAtk = async function () {
    const launch = this.playProjectileEffect2;
    const targets = this.targets, row = targets[0], flights = [];
    // MultiRangedAtkAction consumes a separate entry at every hit_t* marker.
    // Use a private list. Replaying the packet must never expand its rows.
    this.targets = Array(feat.AttNum).fill(row);
    let landed = 0;
    const react = this.reaction4Target;
    this.reaction4Target = function (hit) {
      if (++landed === feat.AttNum) return react.call(this, hit);
      // A miss or parry belongs to the whole combo, as does its damage text.
      if (hit[1][0] === 2) return this.reaction4TargetAction(hit);
      return Promise.resolve();
    };
    this.playProjectileEffect2 = function (...args) {
      const flight = launch.apply(this, args);
      flights.push(flight);
      return flight;
    };
    try {
      await attack.call(this);
      await Promise.all(flights);
      // An alternate skin may have fewer markers. Always reconcile once.
      if (landed < feat.AttNum) await react.call(this, row);
    } finally {
      this.targets = targets;
      this.reaction4Target = react;
      this.playProjectileEffect2 = launch;
    }
  };
}
