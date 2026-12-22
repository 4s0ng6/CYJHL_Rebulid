// Timers run on the event loop's clock, while reconnects and late requests
// compare an absolute deadline. Re-arm if the callback wakes up early.
module.exports = function groupDeadline(deadline, expire) {
  let timer;
  function arm() {
    timer = setTimeout(() => {
      if (Date.now() < deadline) arm();
      else expire();
    }, Math.max(1, deadline - Date.now()));
    timer.unref();
  }
  arm();
  return {cancel: () => clearTimeout(timer)};
};
