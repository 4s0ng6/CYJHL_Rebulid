const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const file=path.join(require('./store.cjs').dir,'notices.json');
let rows=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[];
function commit(next){require('./backup-files.cjs').write(file,next);rows=next;}
function publish(data){
  const title=String(data.title||'').trim(),content=String(data.content||'').trim();
  if(!title||title.length>120||!content||content.length>20000)throw Error('标题限 1～120 字，正文限 1～20000 字');
  const row={id:crypto.randomUUID(),title,content,at:Date.now()};commit([row,...rows]);return {...row};
}
function remove(id){commit(rows.filter(r=>r.id!==id));}
function list(){return rows.map(r=>({...r}));}
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function html(){return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>江湖公告</title><style>body{margin:24px;background:#f7efd9;color:#483422;font:16px/1.8 sans-serif}article{border-bottom:1px solid #cbbd9d;padding:12px 0}p{white-space:pre-wrap;overflow-wrap:anywhere}time{font-size:12px}</style><h1>江湖公告</h1>'+rows.map(r=>'<article><h2>'+escape(r.title)+'</h2><time>'+new Date(r.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'</time><p>'+escape(r.content)+'</p></article>').join('')+(!rows.length?'<p>暂无公告</p>':'')+'</html>';}
function original(){return {statusCode:200,data:rows.map(r=>({notice_name:r.title,notice_content:r.content}))};}
module.exports={publish,remove,list,html,original};
