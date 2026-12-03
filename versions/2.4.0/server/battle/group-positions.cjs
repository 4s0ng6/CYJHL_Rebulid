const living=e=>!e.isDead&&e.hp.remaining>0;
function occupied(g,team,except,includePending=false){
  const cells=[];
  for(const [id,e]of Object.entries(g.players))if(team===1&&id!==except&&living(e)&&!g.escaped.has(id))cells.push(g.positions[id]);
  for(const p of Object.values(g.partners||{}))if(team===1&&p?.active&&p.key!==except&&living(p.entity))cells.push(p.position);
  for(const n of Object.values(g.enemies))if(n.key!==except&&n.entity.team===team&&living(n.entity))cells.push([n.x,n.y]);
  if(includePending&&team===1)for(const [id,input]of Object.entries(g.pendingCommands||{})){
    if(id!==except&&!g.acted.has(id)&&Number(input.action)===10)cells.push(String(input.position).split('|').map(Number));
  }
  return cells;
}
function free(g,team,except){
  const taken=occupied(g,team,except,true);
  return Array.from({length:16},(_,i)=>[i%4,Math.floor(i/4)]).filter(([x,y])=>!taken.some(p=>p[0]===x&&p[1]===y));
}
function partner(g,owner){
  const [x,y]=g.positions[owner],preferred=[x,y-1],cells=free(g,1);
  return cells.find(p=>p[0]===preferred[0]&&p[1]===preferred[1])||cells.sort((a,b)=>Math.abs(a[0]-x)+Math.abs(a[1]-y)-Math.abs(b[0]-x)-Math.abs(b[1]-y))[0];
}
module.exports={occupied,free,partner};
