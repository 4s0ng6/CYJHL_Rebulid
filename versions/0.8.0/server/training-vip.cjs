// RoleBaseInfo.isvip compares server epoch milliseconds, strictly before expiry.
// Neither a legacy boolean flag nor epoch seconds grants month-card benefits.
function endTime(role){
  const value=Number(role.monthCardEnd);
  return Number.isFinite(value)&&value>0?value:0;
}
function active(role,now=Date.now()){return now<endTime(role);}
function secondsRemaining(role,now=Date.now()){return Math.max(0,(endTime(role)-now)/1000);}
module.exports={endTime,active,secondsRemaining};
