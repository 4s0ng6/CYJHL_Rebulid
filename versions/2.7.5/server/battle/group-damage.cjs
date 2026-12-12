// Compatibility export for callers of earlier releases. Damage is now entirely
// supplied by the original DataSkill/skill class, without local population rates.
function areaMultiplier() { return 1; }
module.exports = { areaMultiplier };
