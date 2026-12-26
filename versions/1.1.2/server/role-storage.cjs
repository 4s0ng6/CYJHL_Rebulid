'use strict';
const fs=require('node:fs'),path=require('node:path');
const files=require('./backup-files.cjs');
const defaultSchema=require('./save-schema.cjs');
// Each journal row contains whole changed roles. Replay at most 64 commits
// in normal operation. Never publish a partial replay or migration.
module.exports=function createStorage(dir,seed,schema=defaultSchema){
 const filename=path.join(dir,'roles.json'),journal=path.join(dir,'role-journal');
 fs.mkdirSync(journal,{recursive:true});
 let sequence=0,pending=[];
 const index=name=>Number(name.slice(0,-5));
 const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
 function load(){
  files.recover(dir,schema);
  const exists=fs.existsSync(filename);
  const source=exists?read(filename):{...seed(),roleSchema:schema.current};
  const db=schema.adapt(source);
  let migrate=schema.version(source)<schema.current;
  let next=db.roleJournalSequence??0;
  const names=fs.readdirSync(journal).filter(n=>/^\d{16}\.json$/.test(n)&&index(n)>next).sort();
  for(const name of names){
   if(!Number.isSafeInteger(index(name)))throw Error('角色存档日志编号无效，原档已保留');
   const row=read(path.join(journal,name)),transaction=schema.adapt(row);
   migrate ||= schema.version(row)<schema.current;
   for(const [id,role] of Object.entries(transaction.roles)){
    if(!/^[1-9]\d{0,9}$/.test(id)||String(role?.roleID)!==id)
     throw Error('角色存档日志身份无效，原档已保留');
    db.roles[id]=role;
   }
   next=index(name);
  }
  if(migrate){
   // Save the exact source bytes only for a real upgrade, after all rows
   // have passed. Old journals are superseded by the atomic watermark.
   files.preserve(dir,schema.current,[...(exists?['roles.json']:[]),...names.map(n=>path.join('role-journal',n))]);
   db.roleJournalSequence=next;
   files.write(filename,db);
  }else if(!exists)files.write(filename,db);
  sequence=next;
  pending=names;
  if(migrate)prune();
  return db;
 }
 function prune(){
  try{while(pending.length){fs.unlinkSync(path.join(journal,pending[0]));pending.shift();}}
  catch(error){console.error('角色存档日志清理延期',error.message);}
 }
 function checkpointData(db){return {...db,roleSchema:schema.current,roleJournalSequence:sequence};}
 function checkpoint(db){
  files.write(filename,checkpointData(db));
  prune();
 }
 function commit(roles,db){
  files.recover(dir,schema);
  const next=sequence+1;
  if(!Number.isSafeInteger(next))throw Error('角色存档日志编号已超限');
  const name=String(next).padStart(16,'0')+'.json';
  files.write(path.join(journal,name),{roleSchema:schema.current,roles});
  sequence=next;pending.push(name);
  // The journal is durable. A failed checkpoint must not report a rollback.
  if(pending.length>=64)try{checkpoint(db);}catch(error){console.error('角色存档检查点延期',error.message);}
 }
 function adopt(db){schema.version(db);sequence=db.roleJournalSequence??0;pending=[];}
 return {load,commit,checkpoint,adopt,checkpointData};
};
