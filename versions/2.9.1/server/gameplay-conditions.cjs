const inventory=require('./gameplay-inventory.cjs');
function checker(role,{master=false,graduation=false,now=Date.now()}={}) {
  const finished=Object.fromEntries((role.finishTaskObj||[]).map(s=>String(s).split(',')));
  let entity;
  function attribute(id){
    const b=role.baseValueAy;
    const direct={12:b[18],15:b[3],17:b[22],18:b[23],19:b[31],20:b[30],21:Number(role.marryObj?.marryNpc)||0};
    if(Object.hasOwn(direct,id))return direct[id];
    entity||=require('./battle-runtime.cjs').player(role);
    const values={1:entity.strength.finalValue,2:entity.shenfa.finalValue,3:entity.gengu.finalValue,4:entity.perception.finalValue,5:entity.hp.remaining,6:entity.mp.remaining,11:entity.luckValue??b[17],14:entity.age.finalValue,16:entity.getTotalLook?.()??b[21]};
    return values[id];
  }
  return function check(row){
    if(!row?.length)return true;
    let [type,id,n]=row.map(Number);const own=Object.hasOwn(finished,id);
    if(graduation){
      if(type===33){const table=require('./config/battle-config.json').tables.ge_popular;return Math.max(1,...Object.values(table).filter(c=>Number(role.goodAndEvilData?.prestige||0)>=c.popular).map(c=>c.ID))>=n;}
      if(type!==4&&type!==8)return false;
      n+=Number(require('./config/constants.json')[76])*(role.baseValueAy[47]||[]).filter(id=>id!==10&&id!==11).length;
    }
    switch(type){
      case 1:return master?own:n===4?!own&&!role.acceptTaskArray.some(value=>String(value)===String(id)):own&&(n===0||Number(finished[id])===n);
      case 2:case 3:{const value=attribute(id);if(value===undefined)return false;const equal=[15,18,21].includes(id);return type===2?(equal?value===n||id===18&&(role.baseValueAy[47]||[]).includes(n):value>=n):(equal?value!==n:value<n);}
      case 4:return (role.skillMap[id]?.[0]||0)>=n;
      case 5:return inventory.count(role,id)>=n;
      case 6:return inventory.count(role,id)<n;
      case 8:return (role.skillMap[id]?.[0]||0)<n;
      case 9:{const uid=role.equipments[id];return master?Number(uid)===n:Number(role.PlayerEquip[uid]?.[0]===2?role.PlayerEquip[uid][1]:uid)===n;}
      case 10:return require('./task-intimacy.cjs').effective(role,id)>=n;
      case 11:return require('./task-intimacy.cjs').effective(role,id)<n;
      case 12:return id===0?(role.baseValueAy[47]||[]).length>0:(role.baseValueAy[47]||[]).includes(role.baseValueAy[23]);
      case 13:return (role.marryObj?.cycleObj?.[0]||0)>=id;
      case 14:return (role.marryObj?.cycleObj?.[0]||0)<id;
      case 16:{
        // MarryModel.setRoleMarryInfo uses the most recent parent in cycle[1].
        const cycle=role.marryObj?.cycleObj,parents=cycle?.[1];
        const mother=Array.isArray(parents)?Number(parents.at(-1)):0;
        return Number(cycle?.[0]??0)===0||mother>0&&mother!==id;
      }
      case 18:{
        const run=role.towerRun,node=run?.nodes?.[run.activeEventFloor||run.floor];
        return !!node&&!node.eventDone&&require('./tower/event-policy.cjs').enabled(node.eventID)&&Number(node.eventID)===id;
      }
      case 19:{const current=require('./game-calendar.cjs').weather(role,now);return current.area===id&&current.weather===n;}
      case 20:{const hour=require('./game-calendar.cjs').hour(now);return hour>=id&&hour<=n;}
      case 23:{const wife=Number(role.marryObj?.marryNpc)||0;return n===0?wife===id:n===1&&wife!==id;}
      case 24:return id===0||role.baseValueAy[4]===id;
      case 29:return !role.skillMap[id];
      case 30:return Object.keys(role.npcDeadMap||{}).length>=id;
      case 31:return (role.defeatVillainNum||0)>=id;
      case 32:return role.goodAndEvilData?.type===id;
      case 34:return role.goodAndEvilData?.type!==id;
      case 36:return row.slice(1).map(Number).includes(role.storyId||0);
      case 37:return !row.slice(1).map(Number).includes(role.storyId||0);
      case 38:return require('./martial-evaluation.cjs').level(role)>=id;
      case 39:return require('./martial-evaluation.cjs').level(role)<id;
      default:return false;
    }
  };
}
function expression(role,text,options){
  if(!text||String(text)==='0')return true;
  const rows=String(text).split('|'),required=Number(rows.pop()),check=checker(role,options),passed=rows.filter(r=>check(r.split(','))).length;
  return required===0?passed===rows.length:passed>=required;
}
function master(role,row){const check=checker(role,{master:true});return [1,2,3,4,5].every(i=>check(row['Condition'+i]));}
function book(role,row,upgrading=false){return expression(role,upgrading?row.ConditionUp:row.Condition)&&(row.Menpai.length<=1||row.Menpai.some(id=>id===role.baseValueAy[23]||id===role.goodAndEvilData?.type||(role.baseValueAy[47]||[]).includes(id)));}
module.exports={checker,expression,master,book};
