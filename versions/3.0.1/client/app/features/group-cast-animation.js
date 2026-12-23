// The calculator either supplies a row per cut, or a single final snapshot
// for a whole volley. Never expand the packet itself, even on a replay.
const isHit = name => /^(hit|begin)(_|$)/.test(name);
const vitals = actor => [actor.hp, actor.hpLmt, actor.mp, actor.sd];
const steps = (first, last, count) => Array.from({length:count},
  (_,i) => first + (last-first)*i/(count-1));

// These effects have fewer event markers than impacts. Times are in the
// original Spine track, so the room clock (including speed changes) applies.
function cueTimes(effect, clip, count) {
  const sounds = pattern => clip.events.filter(e => pattern.test(e.name)).map(e => e.time);
  const starts = pattern => Object.entries(clip.slots).filter(([key]) => pattern.test(key))
    .map(([,slot]) => slot.attachment.find(key => key.name).time).sort((a,b) => a-b);
  switch (effect) {
    case 'Qmjszz': // Both directions start miejue_hit1_00 twice.
      return clip.slots.miejue_hit1_00.attachment
        .filter(key => key.name?.endsWith('_00')).map(key => key.time);
    case 'Qmjszd': return [clip.slots.miejue_hit1_00.attachment[0].time];
    case 'Qcrxh1':
    case 'Qcrxh2': return starts(/^1129atk_chongci1_/);
    case 'QbingrenGJ': return starts(/^yanwurj_/);
    case 'Q126401001': return [.0667, .5, .8333]; // Same motion as Qlhrzq.
    // Only use attack sounds for these particular timelines. Several other
    // clips play sounds during wind-up that do not correspond to impacts.
    case 'Qmizong':
    case 'Qwuying':
    case 'Qtianshuangzhang':
    case 'Qqiankunluanwu': return sounds(/^sfx_quan0[123]_wav$/);
    case 'Qchangheluori': return sounds(/^sfx_hit1?_wav$/);
    case 'QbaoyulihuaS': return sounds(/^sfx_jian1_wav$/);
    case 'Qsixiangzhan': return sounds(/^sfx_jian[12]_wav$/);
    case 'Qsuixing': return sounds(/^sfx_(jian[12]|wuqi02)_wav$/);
    case 'QbaoyuLH': // Thirteen needles from the first impact to the closing hit.
      return steps(1.1333, 1.5333, count);
    case 'Qbaihuaqifang':
      return steps(clip.slots.bian_fucheng_huahit_00.attachment[0].time, 1.1, count);
    case 'Qlljt':
      return [0,1,2].map(i => clip.slots['2746zenlong_'+i].attachment[0].time);
    // Both are single strikes. One direction has an extra event a frame
    // or two away from the common marker in the opposite direction.
    case 'QJShualong': return [.0667];
    case 'Qcijgjianling': return [0];
  }
}

// Divide the actual resource loss (capped by remaining HP), retaining the
// integer remainder for later hits. Absorbed damage spends the shield first.
function portion(from, to, left) {
  if (left === 1) return to;
  const next = from.map((value, i) => value + Math.trunc((to[i]-value)/left));
  const shield = from[3]-to[3], hp = from[0]-to[0];
  if (shield > 0 && hp > 0) {
    const damage = Math.floor((hp+shield)/left), absorbed = Math.min(shield, damage);
    next[3] = from[3]-absorbed;
    next[0] = from[0]-(damage-absorbed);
  }
  return next;
}

// Fast volleys overrun MpActor's 150ms last-in-first-out queue. Show the
// native labels at impact, with the most recent numbers stacked by the bar.
const stacks = new WeakMap();
function showDamage(actor, start) {
  if (start == null) return;
  const queue = actor.showLabels;
  for (let i = start; i < queue.length; i++) {
    if (!/^-\d+$/.test(queue[i][0])) continue;
    actor.createLabel(...queue.splice(i--, 1)[0]);
    const label = actor.floatLayer.children.at(-1);
    // Actor children draw behind the flying dragons. The effect and player
    // layers share the arena coordinates. Clear the name and team number.
    const layer = actor.btPanel.effectLayer;
    const sign = layer.convertToNodeSpaceAR(actor.signLabel.node.convertToWorldSpaceAR(cc.v3()));
    label.parent = layer;
    label.zIndex = 1;
    const stack = (stacks.get(actor) || []).filter(node => cc.isValid(node, true));
    stack.unshift(label);
    if (stack.length > 4) stack.pop().destroy();
    stacks.set(actor, stack);
    stack.forEach((node, index) => {
      cc.Tween.stopAllByTarget(node);
      node.setPosition(actor.node.x, sign.y + 27 + 25*index);
      node.opacity = 255;
      cc.tween(node).by(.65, {y:18}).to(.2, {opacity:0}).call(() => node.destroy()).start();
    });
  }
}

function volley(action, rows, markers, react) {
  // One protector can absorb damage for more than one member of an area
  // attack. Each row contributes only the delta from its own preceding row.
  const last = new Map();
  const entries = rows.map(row => {
    const actor = action.actorDic[row[4][4] ?? row[0]];
    const start = last.get(actor) || vitals(actor);
    last.set(actor, row[4]);
    const combo = row[9], count = combo?.count || markers;
    const total = row[1][0] === 2 ? combo?.hitNum ?? count : 0;
    return {actor, row, count, total, left:Math.max(1,total), previous:start.slice(0,4)};
  });
  function land(entry, index, finish = false) {
    const {actor, row, count, total, left, previous} = entry;
    if (!left) return;
    if (!finish) {
      // A skin can have more projectiles than the skill has hit checks.
      const slot = Math.floor((index+1)*count/markers)-1;
      if (slot < Math.floor(index*count/markers)) return;
      if (!total && slot !== count-1) return;
      if (total && row[9]?.landed && !row[9].landed.includes(slot)) return;
    }
    const next = portion(previous, row[4], finish ? 1 : left);
    const snapshot = row.slice();
    snapshot[4] = vitals(actor).map((value,i) => value + (next[i]-previous[i]));
    if (row[4].length > 4) snapshot[4].push(row[4][4]);
    entry.previous = next;
    entry.left = finish ? 0 : left-1;
    // The performer's successive snapshots may include recoil or life steal.
    // Apply only the last one at the end, never rewind it on each area pulse.
    if (entry.left || entry !== entries.at(-1)) snapshot[5] = null;
    const start = actor.showLabels?.length;
    const result = react.call(action, snapshot);
    showDamage(actor, start);
    return result;
  }
  return {entries, land, finish:() => Promise.all(entries.map(e => land(e, -1, true)))};
}

function ranged(action, rows, count, req) {
  const attack = action.concreteAtk, effect = action.playAtkEffect;
  // QkanglongYH releases its first projectile at time zero. Spine starts
  // before MultiRangedAtkAction subscribes. Replay that cue after its listener
  // is attached, unless the native player already launched the first shot.
  action.playAtkEffect = function () {
    const playing = effect.call(this), node = this.atkEffect;
    if (node) {
      const skeleton = node.getComponent(sp.Skeleton);
      const name = skeleton.getCurrent(0)?.animation.name;
      const clip = skeleton.skeletonData?.skeletonJson?.animations?.[name];
      const start = clip?.events?.find(e => !e.time && e.name.startsWith('hit_t'));
      if (start) Promise.resolve().then(() => {
        if (this.atkEffect === node && !this.curIndex)
          node.emit(req('EvName').EvName.ATKEFF_EVT, start.name);
      });
    }
    return playing;
  };
  action.concreteAtk = async function () {
    const launch = this.playProjectileEffect2, react = this.reaction4Target;
    const targets = this.targets, flights = [], hits = volley(this, rows, count, react);
    // The original action consumes one target per hit_t* and only awaits the
    // last flight. Curves of different lengths can land out of launch order.
    this.curIndex = 0;
    this.targets = Array.from({length:count}, () => rows[0].slice());
    this.reaction4Target = hit => hits.land(hits.entries[0], this.targets.indexOf(hit));
    this.playProjectileEffect2 = function (...args) {
      const flight = launch.apply(this, args);
      flights.push(flight);
      return flight;
    };
    try {
      await attack.call(this);
      await Promise.all(flights);
      await hits.finish();
    } finally {
      this.targets = targets;
      this.reaction4Target = react;
      this.playProjectileEffect2 = launch;
    }
  };
}

function timed(action, meta, rows, feat, req) {
  const attack = action.concreteAtk, effect = action.playAtkEffect;
  let sequence;
  for (const key of ['processHit','processHit2']) {
    const native = action[key];
    if (native) action[key] = function (...args) {
      return sequence ? Promise.resolve() : native.apply(this,args);
    };
  }
  action.playAtkEffect = function () {
    const playing = effect.call(this), node = this.atkEffect;
    if (!node || sequence) return playing;
    const skeleton = node.getComponent(sp.Skeleton);
    const name = skeleton.getCurrent(0)?.animation.name;
    const clip = skeleton.skeletonData?.skeletonJson?.animations?.[name];
    if (!clip) return playing;
    const effectID = name.replace(/[AB]$/, '');
    const events = (clip.events || []).filter(e => isHit(e.name));
    const count = meta.impacts || rows[0][9]?.count || feat.AttNum;
    const times = cueTimes(effectID, clip, count);
    const markers = times?.length || events.length;
    if (!times && !meta.separateCuts && markers < 2) return playing;

    const pending = [];
    const hits = !meta.separateCuts && volley(this, rows, markers, this.reaction4Target);
    let cursor = 0;
    const cut = () => {
      if (cursor >= rows.length) return;
      const row = rows[cursor++], actor = this.actorDic[row[4][4] ?? row[0]];
      const start = actor.showLabels?.length;
      const result = this.reaction4Target(row);
      showDamage(actor, start);
      return result;
    };
    const pulse = () => {
      if (this.atkEffect !== node || cursor >= markers) return;
      if (meta.separateCuts) {
        pending.push(cut());
        return;
      }
      const index = cursor++;
      for (const entry of hits.entries) {
        const land = () => hits.land(entry,index);
        pending.push(this.isProjectile()
          ? this.playProjectileEffect(entry.row[0], .25).then(land) : land());
      }
    };
    sequence = async () => {
      await Promise.all(pending);
      if (hits) await hits.finish();
      else while (cursor < rows.length) await cut();
    };
    if (times) {
      for (const time of times) this.btPanel.delay(time).then(pulse);
    } else node.on(req('EvName').EvName.ATKEFF_EVT, event => {
      if (isHit(event)) pulse();
    }, this);
    return playing;
  };
  action.concreteAtk = async function () {
    sequence = null;
    this.index = this.hitSegIndex = 0;
    await attack.call(this);
    if (sequence) await sequence();
    else if (meta.separateCuts)
      while (this.index < rows.length) await this.reaction4Target(rows[this.index++]);
  };
}

// Skin 38 borrows the entire eighteen-palm cast of 1405. Keep its dragon
// projectile, but use 2746's own movement, actor motion and three releases.
// The original methods read the skin synchronously, before starting playback.
function threePalms(action) {
  for (const key of ['takeActions','playAtkAction','playAtkEffect']) {
    const native = action[key];
    action[key] = function (...args) {
      const actor = this.performer, skins = actor.weapToSkinData;
      actor.weapToSkinData = {...skins, 2746:0};
      try { return native.apply(this,args); }
      finally { actor.weapToSkinData = skins; }
    };
  }
}

export function adaptGroupCast(action, item, req) {
  const [skillID, featID, meta, , rows] = item[4];
  const feat = req('CFMgr').getItem(featID, 'feat');
  if (item[5]) {
    // MpBattleUtils.hasEffect checks the bundle index, even when the actual
    // Spine data failed to load. That effect can never call its completion
    // listener. Keep native item accounting and apply the committed snapshots.
    const bundle = cc.assetManager.getBundle('mpbattleres');
    if ([feat.MoveEffect, feat.EffectID, feat.AtkEffect].some(name =>
      name && name !== '0' && !bundle?.get(name+'/'+name, sp.SkeletonData))) {
      action.reaction4TargetAction = () => Promise.resolve();
      action.concreteAtk = async function () {
        for (const row of this.targets) await this.reaction4Target(row);
      };
      return;
    }
  }
  if (skillID === 2746 && Number(action.performer.weapToSkinData?.[2746]) === 38)
    threePalms(action);
  if (!rows.length) return;
  if (meta.formation === 11 && feat.NoHurt && feat.Move === 1) {
    // Null makes the original AOE mover blink to the center for an ally buff.
    action.getTargetGrid = function () {
      const target = this.actorDic[this.targets[0][0]];
      return cc.v2(target.gridX, target.gridY);
    };
  }
  if (meta.formation === 8 && rows.length === 1 && action.playProjectileEffect2) {
    ranged(action, rows, rows[0][9]?.count || feat.AttNum, req);
  } else if (meta.separateCuts || ((!feat.NoHurt || rows.some(row => row[7] > 0)) && !meta.segments &&
      !meta.hitSequence && meta.formation !== 10 && action.processHit)) {
    timed(action, meta, rows, feat, req);
  }
}
