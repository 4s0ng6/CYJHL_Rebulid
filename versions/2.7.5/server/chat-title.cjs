const table=require('./config/extended.json').tables.player_title;
module.exports=function(role){const id=Number(role.equipTitle||role.titleObj?.e||0);return table[id]?10**String(id).length+id:200;};
