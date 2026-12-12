const fs=require('node:fs'),path=require('node:path');
const files=require('./backup-files.cjs');
// roles.json remains the portable checkpoint. Each transaction journals only
// changed roles; a checkpoint every 64 commits bounds startup replay work.
module.exports=function createStorage(dir,seed){
 const filename=path.join(dir,'roles.json'),journal=path.join(dir,'role-journal');
 fs.mkdirSync(journal,{recursive:true});
 let sequence=0,pending=[];
 const entries=()=>fs.readdirSync(journal).filter(name=>/^\d{16}\.json$/.test(name)).sort();
 function load(){
  files.recover(dir);
  let db=fs.existsSync(filename)?JSON.parse(fs.readFileSync(filename,'utf8')):seed();
  if(!fs.existsSync(filename))files.write(filename,db);
  sequence=Number(db.roleJournalSequence)||0;
  pending=entries().filter(name=>Number(name.slice(0,-5))>sequence);
  for(const name of pending){const transaction=JSON.parse(fs.readFileSync(path.join(journal,name),'utf8'));Object.assign(db.roles,transaction.roles);sequence=Math.max(sequence,Number(name.slice(0,-5)));}
  return db;
 }
 function checkpoint(db){
  // The watermark makes interrupted cleanup harmless: older transactions must
  // never overwrite a newer checkpoint when the process starts again.
  files.write(filename,{...db,roleJournalSequence:sequence});
  while(pending.length){fs.unlinkSync(path.join(journal,pending[0]));pending.shift();}
 }
 function commit(roles,db){
  files.recover(dir);
  const name=String(++sequence).padStart(16,'0')+'.json';
  files.write(path.join(journal,name),{roles});pending.push(name);
  // Journal commit is already durable. A failed maintenance checkpoint must
  // not turn a successful transaction into a reported failure or a rollback.
  if(pending.length>=64)try{checkpoint(db);}catch(error){console.error('角色存档检查点延期',error.message);}
 }
 function adopt(db){sequence=Number(db.roleJournalSequence)||0;pending=[];}
 function checkpointData(db){return {...db,roleJournalSequence:sequence};}
 return {load,commit,checkpoint,adopt,checkpointData};
};
