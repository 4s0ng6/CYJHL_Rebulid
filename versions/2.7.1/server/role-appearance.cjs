'use strict';

const faces = require('./config/social.json').tables.face;
const runtime = require('./battle-runtime.cjs');

function appearanceGrade(role) {
  const b = role.baseValueAy;
  return runtime.init().utils.calAppearance(b[39], b[41], b[21]);
}

function setAppearanceGrade(role, grade) {
  const face = faces[grade], b = role.baseValueAy;
  const offset = runtime.init().utils.appearanceScore(b[39] ?? b[9], b[41], 0);
  // Native calAppearance splits the top score band by base looks minus deaths.
  const score = grade >= 3 ? 100 : Math.floor((face.LowerLimit + face.TopLimit) / 2);
  b[21] = score - offset;
  if (grade === 4) b[21] = Math.max(100 + b[41], b[21]);
  if (grade === 3) b[21] = Math.min(99 + b[41], b[21]);
  if (appearanceGrade(role) !== grade) throw Error('当前根骨与死亡次数无法对应此容貌档位');
}

module.exports = {appearanceGrade, setAppearanceGrade};
