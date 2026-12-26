// Local-only imports stay here so the base kit has a closed dependency graph.
// Bypassing the lock still triggers the original walker encounter.
exports.skippedLockEvent = killed => killed.some(id => id === 13020 || id === 13064) ? 0 : 4;
exports.dummies = require('./training-dummies.cjs');
exports.patch = require('../client/rules/rule-composition.js');
exports.graspFeature = require('./grasp-feature.cjs');
exports.migrate = role => require('./seven-school-migration.cjs').migrate(role);
