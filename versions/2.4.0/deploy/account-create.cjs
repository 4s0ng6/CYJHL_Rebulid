// Run as the game service user, with its BZ_DATA_DIR. No default user passwords.
process.env.BZ_PUBLIC = '1';
const fs = require('node:fs');
const account = process.argv[2];
const password = fs.readFileSync(0, 'utf8').trimEnd();
if (!account || password.length < 12 || password.length > 128) throw Error('Usage: account-create.cjs ACCOUNT; provide a 12–128 character password on stdin');
const accounts = require('../server/accounts.cjs');
const result = accounts.batch('create', [{account,password}]);
console.log(JSON.stringify(result));
if (!result[0].ok) process.exitCode = 1;
