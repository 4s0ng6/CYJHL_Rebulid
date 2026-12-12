const fs=require('fs'),path=require('path'),store=require('./store.cjs'),file=path.join(store.dir,'pvp-ladder.json');
const loaded=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
let ladders=loaded===null?{version:1,servers:{}}:Array.isArray(loaded)?{version:1,servers:{1:loaded}}:loaded;
if(!ladders||ladders.version!==1||!ladders.servers||typeof ladders.servers!=='object'||Array.isArray(ladders.servers)||Object.values(ladders.servers).some(ids=>!Array.isArray(ids)||ids.some(id=>!Number.isSafeInteger(id)||id<=0)||new Set(ids).size!==ids.length))throw Error('比武排行榜存档格式无效');
function players(){return require('./online-social.cjs').players();}
function list(){return store.withServer(store.serverID(),()=>{
 const roles=players(),byID=new Map(roles.map(r=>[r.roleID,r]));
 const old=ladders.servers[store.serverID()]||roles.slice().sort((a,b)=>(b.localRankWins||0)-(a.localRankWins||0)||a.roleID-b.roleID).map(r=>r.roleID);
 const ids=old.filter(id=>byID.has(id));for(const r of roles)if(!ids.includes(r.roleID))ids.push(r.roleID);
 return ids.map(id=>byID.get(id));
});}
function win(winner,loser){const ids=list().map(r=>r.roleID),a=ids.indexOf(Number(winner)),b=ids.indexOf(Number(loser));if(a<0||b<0)throw Error('比武角色不属于当前服务器');if(a>b)[ids[a],ids[b]]=[ids[b],ids[a]];
 const next=structuredClone(ladders);next.servers[store.serverID()]=ids;
 fs.writeFileSync(file+'.tmp',JSON.stringify(next));fs.renameSync(file+'.tmp',file);ladders=next;
}
// The original rank UI consumes a separate six-row challenge window (myRank).
// At the top it contains ranks 1..6; afterwards it is self plus five above.
function challengeWindow(roleID,roles=list()){
 const index=roles.findIndex(r=>r.roleID===Number(roleID));
 if(index<0)return [];
 return roles.slice(Math.max(0,index-5),Math.max(6,index+1));
}
function canChallenge(from,to){const roles=list();return Number(from)!==Number(to)&&challengeWindow(from,roles).some(r=>r.roleID===Number(to));}
module.exports={list,win,challengeWindow,canChallenge};
