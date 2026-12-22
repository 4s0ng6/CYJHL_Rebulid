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
  const rule = Object.freeze({pointsPerCoin: 0.05, coinBags, adjustedSilver});
  if (typeof module === 'object' && module.exports) module.exports = rule;
  else root.MapleRogueSilver = rule;
})(globalThis);
