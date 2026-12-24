'use strict';
const {sets,links} = require('./path-catalogue.cjs');
const {treasureName} = require('./treasure-suits.cjs');
const entries = new Map(), routes = new Map(), byPiece = new Map();
for (const suit of sets) {
  for (const [,ids] of suit.variants) for (const id of ids) byPiece.set(id,suit);
  suit.items = suit.branches.map(([name,description],slot) => {
    const id = 9610000 + suit.id*10 + slot;
    entries.set(id,{id,name:treasureName(name),description,route:suit.id,slot,max:slot===2 ? 1 : 3});
    return id;
  });
  routes.set(suit.id,suit);
}
const recipes = links.map(([left,right,name,description],i) => {
  const entry={id:9620001+i,name:treasureName(name),description,pair:[left,right],link:i+1,max:1};
  entries.set(entry.id,entry);
  return entry;
});
const own = (bag,id) => bag[id]>0 || (id>=33 && id<=36 && bag[id+4]>0);
const ready = (bag,suit) => suit.variants.some(([,ids])=>ids.every(id=>own(bag,id)));
const complete = bag => sets.filter(suit=>ready(bag,suit));
const rank = (role,id) => role.endlessPaths?.ranks[id] || 0;
function pageSize(role) {
  const beggar=routes.get(1);
  return rank(role,beggar.items[2]) && ready(role.treasure,beggar) ? 5 : 3;
}
function state(role) {
  return role.endlessPaths ||= {ranks:{},first:[],seen:[],missing:{},due:{},serial:0,misses:0};
}
const dict = v => !!v && typeof v==='object' && !Array.isArray(v);
const count = n => Number.isSafeInteger(n) && n>=0;
function valid(data) {
  return data === undefined || (dict(data) && dict(data.ranks) && dict(data.due) && dict(data.missing) &&
    count(data.serial) && count(data.misses) && [data.first,data.seen].every(a=>Array.isArray(a) &&
      a.every(id=>routes.has(id)) && new Set(a).size===a.length) &&
    Object.entries(data.ranks).every(([id,n])=>count(n) && n>0 && n<=entries.get(+id)?.max) &&
    Object.entries(data.due).every(([id,n])=>entries.get(+id)?.pair && count(n)) &&
    Object.entries(data.missing).every(([id,n])=>byPiece.has(+id) && count(n)) &&
    (data.carry===undefined || dict(data.carry) && Object.values(data.carry).every(n=>count(n)&&n<=10)));
}
function active(role) {
  const data=role.endlessPaths;
  if (!data || !Object.keys(data.ranks).length) return;
  const levels={}, linked=[];
  for (const suit of complete(role.treasure)) {
    const row=suit.items.map(id=>rank(role,id));
    if (row.some(Boolean)) levels[suit.id]=row;
  }
  for (const {id,pair,link} of recipes) if (rank(role,id) && pair.every(k=>levels[k]?.[2])) linked.push(link);
  const purified=[37,38,39,40].filter(id=>role.treasure[id]>0).length;
  const light=Object.keys(role.endlessBooks || {}).filter(id=>require('./skills.cjs').catalogue[id]?.type===2).length;
  return {levels,linked,purified,light,carry:data.carry};
}
function eligible(role,entry) {
  if (!entry || rank(role,entry.id)>=entry.max) return false;
  if (entry.pair) return entry.pair.every(k=>ready(role.treasure,routes.get(k)) && rank(role,routes.get(k).items[2]));
  const s=routes.get(entry.route);
  return ready(role.treasure,s) && (entry.slot!==2 || rank(role,s.items[0])+rank(role,s.items[1])>=3);
}
function card(role,entry,held=false) {
  const {id,name,route,slot,pair,description}=entry;
  const n=rank(role,id)+Number(!held);
  const label=pair?'联动':slot===2?'终阶':'专属·'+n+'重';
  const source=(pair || [route]).map(k=>routes.get(k).name).join(' × ');
  const enabled=(pair || [route]).every(k=>ready(role.treasure,routes.get(k)));
  const next=held && slot===2 ? recipes.filter(e=>e.pair.includes(route)).map(e=>{
    const partner=routes.get(e.pair.find(k=>k!==route));
    const status=rank(role,e.id)?'已获得':eligible(role,e)?'待选取':'需'+entries.get(partner.items[2]).name;
    return e.name+' · '+status;
  }) : [];
  return {kind:'path',id,name,star:slot===2||pair?3:2,count:n,label,
    description:[label+'　'+source+(enabled?'':'（缺件暂停）'),description,...next].join('\n')};
}
function inventory(role) {
  return Object.keys(role.endlessPaths?.ranks || {}).map(id=>card(role,entries.get(+id),true));
}
// Visits do not advance the ordinary chest guarantee counters.
function available(role) {
  return [...entries.values()].filter(entry=>eligible(role,entry)).map(entry=>card(role,entry));
}
function progress(role,id) {
  const suit=byPiece.get(id>=37 && id<=40 ? id-4 : id);
  if (!suit || !ready(role.treasure,suit)) return;
  const [a,b,z]=suit.items.map(key=>rank(role,key));
  return suit.name+'　'+(z?'已获'+entries.get(suit.items[2]).name:'终阶进度 '+Math.min(3,a+b)+'/3')+
    '\n'+suit.items.slice(0,2).map((key,i)=>entries.get(key).name+' '+[a,b][i]+'/3').join('\n');
}
function register(role) {
  const data=state(role);
  for (const {id} of complete(role.treasure)) if (!data.seen.includes(id)) {
    data.first.push(id);
    data.seen.push(id);
  }
  for (const e of recipes) if (eligible(role,e) && data.due[e.id]===undefined) data.due[e.id]=data.serial+1;
}
function claim(role,id) {
  const e=entries.get(id);
  if (!eligible(role,e)) return {eRet:0,message:'此项进阶已满或前置未满足'};
  const data=state(role);
  data.ranks[id]=rank(role,id)+1;
  delete data.due[id];
  register(role);
  const reward=card(role,e,true);
  return {eRet:1,message:'获得'+reward.name+'（'+reward.label+'）',reward};
}
// Both boss pages are built before either page is claimed. Only their
// reservation set and display counters change between draws.
function plan(role,reserved,random) {
  register(role);
  const d=state(role), serial=++d.serial;
  const candidates=complete(role.treasure).map(s=>({route:s.id,
    pool:s.items.map(id=>entries.get(id)).filter(e=>!reserved.has(e.id)&&eligible(role,e))})).filter(c=>c.pool.length);
  const first=d.first.map(id=>candidates.find(c=>c.route===id)).find(Boolean);
  const picked=[];
  const pick=arr=>arr[Math.floor(random()*arr.length)];
  if (candidates.length && (first || d.misses>=2 || random()<.35)) {
    const suit=first || pick(candidates);
    picked.push(pick(suit.pool));
    d.first=d.first.filter(id=>id!==suit.route);
    d.misses=0;
  } else if (candidates.length) d.misses++;
  const link=recipes.filter(e=>d.due[e.id]<=serial && eligible(role,e) && !reserved.has(e.id))
    .sort((a,b)=>d.due[a.id]-d.due[b.id] || a.id-b.id)[0];
  if (link) {
    picked.push(link);
    d.due[link.id]=serial+3;
  }
  for (const e of picked) reserved.add(e.id);
  return picked.map(e=>card(role,e));
}
function lastPieces(role,matching) {
  const d=state(role);
  const ids = matching.map(r=>r.reward.id).filter(id=>{
    const suit=byPiece.get(id);
    return suit?.variants.some(([,parts])=>parts.includes(id) && parts.every(p=>p===id || own(role.treasure,p)));
  });
  for (const id of Object.keys(d.missing)) if (!ids.includes(Number(id))) delete d.missing[id];
  for (const id of ids) d.missing[id] ??= d.serial;
  return ids.filter(id=>d.serial-d.missing[id]>=4).sort((a,b)=>d.missing[a]-d.missing[b])[0];
}
function shown(role,page) {
  for (const c of page) delete role.endlessPaths.missing[c.id];
}
module.exports={sets,entries,recipes,ready,own,active,inventory,available,progress,valid,register,claim,plan,lastPieces,shown,pageSize};
