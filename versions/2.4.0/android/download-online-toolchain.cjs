// Only the Java compiler and Android packaging tools are needed for online APKs.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process');
const dir=path.resolve(__dirname,'../../../ori/toolchain/android');fs.mkdirSync(dir,{recursive:true});
const java=require('./toolchain-sources.json').java;
async function curl(url,file){await new Promise((resolve,reject)=>{const p=spawn('curl.exe',['--fail','--location','--silent','--show-error','--retry','2','--max-time','300','--output',file,url],{stdio:['ignore','ignore','pipe']});let error='';p.stderr.on('data',b=>error+=b);p.on('error',reject);p.on('exit',code=>code?reject(Error(error)):resolve());});}
async function download(name,url,checksum,algorithm='sha256'){
 const file=path.join(dir,name);if(fs.existsSync(file)&&crypto.createHash(algorithm).update(fs.readFileSync(file)).digest('hex')===checksum)return;
 await curl(url,file+'.part');if(crypto.createHash(algorithm).update(fs.readFileSync(file+'.part')).digest('hex')!==checksum)throw Error('Checksum mismatch '+name);fs.renameSync(file+'.part',file);console.log('verified',name,fs.statSync(file).size);
}
(async()=>{
 await curl('https://dl.google.com/android/repository/repository2-1.xml',path.join(dir,'repository.xml'));
 const xml=fs.readFileSync(path.join(dir,'repository.xml'),'utf8'),sdk=[];
 for(const id of ['build-tools;35.0.0','platforms;android-35']){
  const section=xml.match(new RegExp('<remotePackage path="'+id+'"[\\s\\S]*?</remotePackage>'))?.[0];if(!section)throw Error('Missing '+id);
  const archives=[...section.matchAll(/<archive>[\s\S]*?<\/archive>/g)].map(m=>m[0]);const row=archives.find(a=>a.includes('<host-os>windows</host-os>'))||archives.find(a=>!a.includes('<host-os>'));
  const name=row.match(/<url>(.*?)<\/url>/)[1],checksum=row.match(/<checksum[^>]*>(.*?)<\/checksum>/)[1];sdk.push({id,file:name,url:'https://dl.google.com/android/repository/'+name,sha1:checksum});
 }
 fs.writeFileSync(path.join(dir,'sdk.json'),JSON.stringify(sdk,null,2));fs.writeFileSync(path.join(dir,'java.json'),JSON.stringify(java,null,2));
 await Promise.all([download('jdk.zip',java.link,java.checksum),...sdk.map(s=>download(s.file,s.url,s.sha1,'sha1'))]);
})().catch(e=>{console.error(e);process.exitCode=1;});
