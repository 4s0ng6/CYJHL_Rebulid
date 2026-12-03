// Semantic views of JSON config values. No derived table may replace raw data.
const madFields = new Set(['offset','xo','chsm','_actIntv','_value','tag']);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const integer = value => finite(value) && Number.isInteger(value);
function single(value, valid) {
  return Array.isArray(value) && value.length === 1 && Object.hasOwn(value,0) &&
    Reflect.ownKeys(value).length === 2 && valid(value[0]);
}
function isMadNumber(value) {
  const keys = Reflect.ownKeys(value);
  return keys.length === madFields.size && keys.every(key => madFields.has(key)) &&
    integer(value.offset) && integer(value.xo) && typeof value.tag === 'string' &&
    single(value.chsm,integer) && single(value._actIntv,integer) && single(value._value,finite) &&
    finite(value._value[0] - value.offset);
}
function normalize(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(normalize);
  if (isMadNumber(value)) {
    // The original getter calls Math.floor but returns the unrounded difference.
    // xo/chsm/_actIntv are not part of that returned value. Keep the tag/type.
    return {$type:'MadNumber',tag:value.tag,value:value._value[0] - value.offset};
  }
  // Unknown or incomplete wrappers remain ordinary objects, including every raw
  // field. Object.fromEntries also preserves a JSON field named "__proto__".
  return Object.fromEntries(Object.entries(value).map(([key,child]) => [key,normalize(child)]));
}
module.exports = {normalize};
