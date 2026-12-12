// Node's Android build omits ICU property escapes. Keep account validation portable.
const pattern =
  /^[A-Za-z0-9_\u00c0-\u02ff\u0370-\u052f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af.-]{2,32}$/;
module.exports = (value) => typeof value === "string" && pattern.test(value);
