// Ordinary Wuliang exploration only. The original result screen reports useCoins.
(function (root) {
  // No payout table in the client. Small payouts are observed samples.
  // Keep the previous 1000 as a local possibility alongside the observed
  // 1200. Equal weights are a compatibility choice pending more observations.
  const coinBags = Object.freeze({
    9607: Object.freeze([300,400,600]),
    9608: Object.freeze([1000,1200]),
  });
  const rule = Object.freeze({pointsPerCoin: 0.05, coinBags});
  if (typeof module === 'object' && module.exports) module.exports = rule;
  else root.MapleRogueSilver = rule;
})(globalThis);
