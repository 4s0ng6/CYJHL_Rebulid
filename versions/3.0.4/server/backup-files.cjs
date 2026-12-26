const fs = require("node:fs"),
  path = require("node:path");
function write(file, value) {
  const fd=fs.openSync(file+".tmp",'w');
  try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.renameSync(file + ".tmp", file);
}
// Keep source bytes in the save directory, outside all HTTP roots. A
// migration cannot replace its input if the backup runs out of space.
function preserve(dir,to,names) {
  const folder=fs.mkdtempSync(path.join(dir,'before-schema-'+to+'-'));
  for (const name of names) {
    const target=path.join(folder,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(path.join(dir,name),target,fs.constants.COPYFILE_EXCL);
  }
  return folder;
}
const defaultSchema=require('./save-schema.cjs');
function recover(dir,schema=defaultSchema) {
  const journal = path.join(dir, "import-pending.json");
  if (!fs.existsSync(journal)) return;
  const data = JSON.parse(fs.readFileSync(journal, "utf8"));
  const roles=schema.adapt(data.roles);
  if(schema.version(data.roles)<schema.current)preserve(dir,schema.current,['import-pending.json']);
  write(path.join(dir, "roles.json"), roles);
  write(path.join(dir, "accounts.json"), data.accounts);
  if(data.realms!==undefined)write(path.join(dir,'realms.json'),data.realms);
  const roleJournal=path.join(dir,'role-journal');
  if(fs.existsSync(roleJournal))for(const name of fs.readdirSync(roleJournal))if(/^\d{16}\.json$/.test(name))fs.unlinkSync(path.join(roleJournal,name));
  fs.unlinkSync(journal);
}
function commit(dir, data) {
  // Never replace an earlier committed transaction until its materialization
  // has finished. A pending journal is the durable source of truth.
  recover(dir);
  if (defaultSchema.version(data.roles)!==defaultSchema.current)
    throw Error('请先完成存档适配');
  write(path.join(dir, "import-pending.json"), data);
  // The journal rename is the cross-file commit point. Reporting an error
  // after it would make a durable operation look rolled back. Callers publish
  // the same snapshot in memory; startup or the next write retries recovery.
  try { recover(dir); }
  catch (error) { console.error("账号与角色存档物化延期", error.message); }
}
module.exports = { recover, commit, write, preserve };
