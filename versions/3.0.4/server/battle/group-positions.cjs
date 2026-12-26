const living=e=>!e.isDead&&e.hp.remaining>0;
function occupied(g,team,except,includePending=false){
  const cells=[];
  for(const [id,e]of Object.entries(g.players))if(team===1&&id!==except&&living(e)&&!g.escaped.has(id))cells.push(g.positions[id]);
  for(const [id,p] of Object.entries(g.partners||{}))if(team===1&&p?.active&&!g.escaped.has(id)&&p.key!==except&&living(p.entity))cells.push(p.position);
  for(const n of Object.values(g.enemies))if(n.key!==except&&n.entity.team===team&&living(n.entity))cells.push([n.x,n.y]);
  if(includePending&&team===1)for(const [id,input]of Object.entries(g.pendingCommands||{})){
    if(id!==except&&!g.acted.has(id)&&Number(input.action)===10)cells.push(String(input.position).split('|').map(Number));
  }
  return cells;
}
// Native formations enumerate a 4 × 4 grid, left to right, by row.
function emptySlots(taken,row=0,rows=4){
  const cells=[];
  for(let y=0;y<4;y++)if(y>=row&&y<row+rows)
    for(let x=0;x<4;x++)if(!taken.some(([a,b])=>x===a&&y===b))cells.push([x,y]);
  return cells;
}
function free(g,team,except){
  return emptySlots(occupied(g,team,except,true));
}
function partner(g,owner){
  const [x,y]=g.positions[owner],preferred=[x,y-1],cells=free(g,1);
  return cells.find(p=>p[0]===preferred[0]&&p[1]===preferred[1])||cells.sort((a,b)=>Math.abs(a[0]-x)+Math.abs(a[1]-y)-Math.abs(b[0]-x)-Math.abs(b[1]-y))[0];
}
module.exports={occupied,emptySlots,free,partner};
