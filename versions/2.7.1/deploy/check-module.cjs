'use strict';
const fs = require('node:fs');
const modules = require('../server/external-modules.cjs');

try {
  const [file, expectedSha256, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw Error('用法：node deploy/check-module.cjs 模块.zip [整包SHA256]');
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > modules.MAX_PACKAGE_BYTES) throw Error('请选择符合大小限制的模块 ZIP 文件');
  const metadata = modules.inspect(fs.readFileSync(file), expectedSha256);
  console.log(JSON.stringify(metadata, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
