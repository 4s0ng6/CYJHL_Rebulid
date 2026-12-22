// Local-only imports stay here so the base kit has a closed dependency graph.
exports.extras = require('../client/rules/local-extras.js');
exports.dummies = require('./training-dummies.cjs');
exports.patch = require('../client/rules/rule-composition.js');
exports.graspFeature = require('./grasp-feature.cjs');
exports.migrate = role => require('./seven-school-migration.cjs').migrate(role);
