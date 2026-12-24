// Ordinary Wuliang exploration only. The original result screen reports useCoins.
(function (root) {
  // One uniformly selected entry per bag, including when opening a stack.
  const coinBags = Object.freeze({
    9607: Object.freeze([300,400,500,600,700]),
    9608: Object.freeze([800,900,1000,1100,1200,1300]),
  });
  function adjustedSilver(subtotal, percent = 0) {
    return Math.max(0, Math.floor(subtotal * (100 + percent) / 100));
  }
  // Ef142 calls recoverCoins once for each successful native roll. Keep
  // those rolls on the attacking entity until its victory is committed.
  // A replacement battle gets a new entity, even at the same point.
  const thefts = new WeakMap();
  function deferTheft(actor) {
    if (actor.outwitSkill !== 1991 || thefts.has(actor)) return;
    thefts.set(actor, 0);
    const recover = actor.recoverCoins;
    actor.recoverCoins = function(amount) {
      if (this.curSkillID !== 1991) return recover.call(this, amount);
      if (!this.isDead) thefts.set(this, thefts.get(this) + amount);
    };
  }
  function pendingTheft(actor) {
    return thefts.get(actor) || 0;
  }
  const rule = Object.freeze({pointsPerCoin: 0.05, coinBags, adjustedSilver, deferTheft, pendingTheft});
  if (typeof module === 'object' && module.exports) module.exports = rule;
  else root.MapleRogueSilver = rule;
})(globalThis);
