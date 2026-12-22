const store = require('../store.cjs');
const constants = require('../config/constants.json');

function maxSpeed(leader, now = Date.now()) {
  return constants[leader.monthCardEnd > now ? 131 : 130];
}

function followLeader(g,team) {
  const id=g.soloOwner||team.leader;
  if(g.leaderID!==id){
    g.leaderID=id;
    g.seq++;
  }
}

function select(g,speed) {
  const leader=store.get();
  if(Number(leader.roleID)!==Number(g.leaderID))return '倍速由队长设置';
  if(!Number.isSafeInteger(speed)||speed<1||speed>maxSpeed(leader))return '超过当前月卡可用的战斗倍速';
  // Do not advertise a setting if its durable write failed.
  require('../accounts.cjs').groupPlaybackSpeed(leader,speed);
}

function state(g) {
  const leader=store.withRole(g.leaderID,()=>store.get()),max=maxSpeed(leader);
  // Like BattlePlayerPanel.updatePlaySpeed, clamp playback without replacing
  // the saved preference when the card expires or another realm has a lower cap.
  const speed=Math.min(require('../accounts.cjs').groupPlaybackSpeed(leader),max);
  if(g.speed!==undefined&&g.speed!==speed)g.seq++;
  g.speed=speed;
  return {
    speed,
    maxSpeed: max,
    monthCardEndTimes: Object.fromEntries(
      Object.keys(g.players).map(id => [id,(Number(id)===Number(g.leaderID)?leader:
        store.withRole(id,()=>store.get())).monthCardEnd||0]),
    ),
  };
}

module.exports = { followLeader, select, state };
