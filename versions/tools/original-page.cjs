// Read an existing client with shared Node's native CDP/WebSocket support.
// Never launch, navigate or close the user's browser.
async function connect(url, timeoutMs) {
  const socket = new WebSocket(url), pending = new Map();
  let serial = 0;
  const rejectPending = error => {
    for (const request of pending.values()) { clearTimeout(request.timer); request.reject(error); }
    pending.clear();
  };
  socket.addEventListener('message', event => {
    let message;
    try { message = JSON.parse(event.data); }
    catch { rejectPending(Error('Invalid CDP response')); return; }
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id); clearTimeout(request.timer);
    message.error ? request.reject(Error(message.error.message)) : request.resolve(message.result);
  });
  socket.addEventListener('close', () => rejectPending(Error('Original client CDP connection closed')));
  socket.addEventListener('error', () => rejectPending(Error('Original client CDP connection failed')));
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.close(); reject(Error('CDP connection timed out')); }, Math.min(timeoutMs, 10000));
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, {once:true});
      socket.addEventListener('error', () => { clearTimeout(timer); reject(Error('Cannot connect to original client CDP')); }, {once:true});
    });
  } catch (error) { socket.close(); throw error; }
  return {
    async evaluate(expression) {
      const result = await new Promise((resolve, reject) => {
        const id = ++serial;
        const timer = setTimeout(() => { pending.delete(id); reject(Error('Original client evaluation timed out')); }, timeoutMs);
        pending.set(id, {resolve,reject,timer});
        try { socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}})); }
        catch (error) { clearTimeout(timer);pending.delete(id);reject(error); }
      });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result?.value;
    },
    close() { rejectPending(Error('CDP inspection finished')); socket.close(); },
  };
}
async function evaluate(code, { originalOnly = false, timeoutMs = 60000 } = {}) {
  const endpoint = new URL(process.env.BZ_EXPORT_CDP || 'http://127.0.0.1:9222');
  if (!['http:', 'https:'].includes(endpoint.protocol)) throw Error('BZ_EXPORT_CDP must be an HTTP(S) debug endpoint');
  if (!endpoint.pathname.endsWith('/')) endpoint.pathname += '/';
  const response = await fetch(new URL('json/list', endpoint), {signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Cannot list original client CDP pages: HTTP ' + response.status);
  const targets = await response.json();
  for (const target of targets) {
    if (target.type !== 'page' || !target.webSocketDebuggerUrl) continue;
    const page = await connect(target.webSocketDebuggerUrl, timeoutMs);
    try {
      const probe = originalOnly ? `(()=>{
        if(typeof window.__require!=='function')return false;
        const c=window.__require('CFMgr');
        return !window.LocalGame&&!window.MapleBZHost&&!c.localRules050&&!c.localExternalTreasureRules;
      })()` : "typeof window.__require === 'function'";
      if (!await page.evaluate(probe).catch(() => false)) continue;
      return await page.evaluate(code);
    } finally { page.close(); }
  }
  throw Error('Open an unmodified original game client and load its configuration before exporting');
}
module.exports = { evaluate };
