const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {resourceURL} = require('./source-origin.cjs');
const oriRoot = require('../context.cjs').oriRoot;
const root = oriRoot;
async function get(p) {
  const dest = p.startsWith('assets/') ? path.join(root,p) : path.join(require('../context.cjs').webRoot,p);
  if (fs.existsSync(dest)) return;
  const r = await fetch(resourceURL(p));
  if (!r.ok) throw Error(p + ': ' + r.status);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.subarray(0, 50).toString().includes('<html>')) throw Error('HTML: ' + p);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, bytes);
  console.log(p, bytes.length);
}
async function main() {
  await get('src/settings.b2f95.js');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(require('../context.cjs').webRoot, 'src/settings.b2f95.js'), 'utf8'), ctx);
  for (const p of ['main.83f7f.js', 'style-mobile.74434.css']) await get(p);
  const jobs = Object.entries(ctx.window._CCSettings.bundleVers);
  await Promise.all(Array.from({length: 8}, async () => {
    while (jobs.length) {
      const [name, version] = jobs.shift();
      await get(`assets/${name}/config.${version}.json`);
      if (name === 'scripts') {
        fs.copyFileSync(path.join(oriRoot, 'runtime/index.b76a4.js'), path.join(root, `assets/${name}/index.${version}.js`));
      } else await get(`assets/${name}/index.${version}.js`);
    }
  }));
}
main().catch(e => { console.error(e); process.exitCode = 1; });
