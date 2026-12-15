// 无尽轮回设计稿 07. All mutable counters live on one battle. The adapters
// below dispatch only for its entities and never change the shared data tables.
(function(root) {
  'use strict';
  const games=new WeakMap(), installed=new WeakSet();
  function hook(object,key,fn) {
    const original=object[key];
    object[key]=function(...args){return fn.call(this,original,args);};
  }
  function dispatch(req) {
    const skill=req('Skill').prototype, data=req('DataSkill').prototype;
    if (installed.has(skill)) return;
    installed.add(skill);
    for (const [proto,names] of [[skill,['performSkill','calculateAtk','counterAtk','testParry']],
      [data,['testHit','applyDamage']]]) {
      for (const name of names) hook(proto,name,function(original,args) {
        const game=games.get((this._performer || this.owner)?.battleSystem);
        return game ? game[name](this,args,original) : original.apply(this,args);
      });
    }
  }
  function levels(input) {
    const get=(id,side)=>input.levels[id]?.[side] || 0;
    return {A:id=>get(id,0),B:id=>get(id,1),Z:id=>get(id,2),L:id=>input.linked.includes(id)};
  }
  function permanent(req,p,input) {
    const {A,B}=levels(input), Raw=req('RawBonus');
    const add=(id,value,mult=0)=>{
      if (value || mult) p.id2AttributeDic[id].addRawBonus(new Raw(value,mult/100));
    };
    for (let key=1;key<=4;key++) add(key,0,A(1)*5);
    add(10,[0,10,25,40][B(1)]);
    add(51,A(3)*20);
    add(23,B(3)*10);
    add(6,0,A(5)*10);
    p.endlessExtraMP=0;
    if (input.levels[5]) {
      const without=new Raw(0,-(1+A(5))/10);
      const max=p.mp.finalValue;
      p.mp.addRawBonus(without);
      p.endlessExtraMP=Math.max(0,Math.floor(max-p.mp.finalValue));
      p.mp.removeRawBonus(without);
    }
    for (const key of [7,8]) add(key,2*B(6)*Math.min(5,input.light));
    const strength=[30,45,60,80][A(9)];
    add(1,strength-30);
    add(22,Math.floor(strength/20)*2*B(9)+2*A(10)*input.purified);
    add(5,250*B(10)*input.purified+2000*A(15)+700*A(21));
    add(12,2*(B(20)+B(21)));
    add(38,5*A(20)+3*A(22));
    add(39,8*B(22));
  }
  function prepare(req,p,enemy,forms,input) {
    dispatch(req);
    const {A,B,Z,L}=levels(input);
    const factory=req('StatusEffectFactory'),Raw=req('RawBonus'),Final=req('FinalBonus');
    const floor=Math.floor, min=Math.min, max=Math.max;
    const at=(a,id)=>a.getStateByEffectID(id);
    const stacks=(id,a=p)=>at(a,id)?.numOverlap || 0;
    const hp=()=>p.hp.finalValue, ratio=()=>p.hp.remaining/p.hp.limit;
    const roll=chance=>chance>=1 || (chance>0 && p.battleSystem.getRand()<chance);
    const remove=(a,id)=>{const old=at(a,id);if (old) a.removeStatusEffect(old);};
    function put(a,id,n=1,source=a,rounds) {
      if (!n || a.isDead) return;
      const eff=factory.createStatusEffect(id,source,a,0);
      eff.numOverlap=n;
      if (rounds) eff.numRounds=rounds;
      return a.addStatusAtOnce(eff);
    }
    function take(a,id,n) {
      const old=at(a,id);
      if (!old) return 0;
      const used=min(n,old.numOverlap),left=old.numOverlap-used;
      const caster=old.caster;
      a.removeStatusEffect(old);
      if (left) put(a,id,left,caster);
      return used;
    }
    const tmp=(id,n,list)=>{
      if (!n) return;
      const attr=p.id2AttributeDic[id], bonus=new Raw(n);
      attr.addRawBonus(bonus);
      list?.push(()=>attr.removeRawBonus(bonus));
    };
    function shield(n) {
      if (n<=0) return;
      const value=p.sd.remaining+floor(n);
      p.sd.addRawBonus(new Raw(floor(n)));
      p.sd.remaining=value;
    }
    // Read the permanent loadout before BattleSystemRogue installs opening buffs.
    const defense=p.defense.finalValue,penetration=p.penetration.finalValue;
    const bag={strength:3,storage:0,straw:0,block:0,immune:Z(10)&&input.purified===4,
      guHeal:0,breaths:0,credits:0,extension:0,extra:0,turn:0,lockUntil:0,cleanUntil:0};
    let action=null,direct=false,secondary=false,advance=false,opening=false;
    const linkedAudio=Z(13)&&Z(19);
    const audioIDs=[2459,2467,2471,2463];
    // S13 and S19 share two native status IDs. Preserve one native stack,
    // tracking the second set's own count through consumption and inheritance.
    const separate=input.levels[13] && input.levels[19];
    const other={2459:0,2463:0}, correction={};
    function adjust(id) {
      if (!separate || !Object.hasOwn(other,id)) return;
      const attr=id===2459?p.finalAtkBonus:p.id2AttributeDic[22];
      if (correction[id]) attr.removeRawBonus(correction[id]);
      const value=other[id]*(id===2459?10+2*A(19):2+B(19));
      const bonus=correction[id]=new Raw(value);
      attr.addRawBonus(bonus);
    }
    const listCount=()=>separate?other[2463]:stacks(2463);
    function reduceList(n) {
      if (separate) {other[2463]=n;adjust(2463);}
      else take(p,2463,max(0,stacks(2463)-n));
    }
    function food() {
      if (p.isDead || p.hasEffectType(238)) return;
      const amount=floor(hp()*(4+A(4))*(ratio()<.4 ? 1+.25*B(4) : 1)/100);
      const overflow=max(0,amount-(p.hp.limit-p.hp.remaining));
      p.heal(amount);
      if (Z(4)) bag.storage=min(floor(hp()*.15),bag.storage+overflow);
    }
    function clear(predicate) {
      const removeList=[];
      for (let node=p.statusEffects.begin();node.data;node.next()) if (predicate(node.data)) removeList.push(node.data);
      for (const status of removeList) p.removeStatusEffect(status);
    }
    const control=s=>s.Effect===3 || s.Effect===6;
    function lock(truncated=false) {
      if (!Z(2) || bag.usedLock || p.hp.remaining<=0 || (ratio()>=.4 && !truncated)) return;
      bag.usedLock=true;
      bag.lockUntil=bag.turn+3;
      bag.low=truncated?min(.39,ratio()):ratio();
      if (L(3)) {clear(control);bag.immune=input.purified===4;}
    }
    function guHeal(n) {
      if (!L(4) || bag.turn>=bag.lockUntil || bag.guHeal>=8) return;
      n=min(8-bag.guHeal,n);
      bag.guHeal+=n;
      p.heal(floor(hp()*n/100));
    }
    function addGu(a,n) {
      if (stacks(2456,a)>=15) return;
      secondary=true;
      try {put(a,2456,n,p);} finally {secondary=false;}
    }
    function extendPot() {
      const state=at(p,2510);
      if (state) state.numRounds++;
      else put(p,2510,1,p,1);
    }
    function capped() {
      if (!Z(8) || bag.capped || stacks(2387)<5+B(8)) return;
      bag.capped=true;
      put(p,2322,max(0,8-stacks(2322)));
      if (L(15)) bag.strength=3;
      if (L(16)) put(p,2492,5);
    }
    function breath() {
      const amount=floor((floor(p.mp.finalValue*.12)+100)*(1+.25*A(11)));
      if (!advance) {p.recoverMp(amount);return;}
      advance=false;
      const excess=max(0,amount*2+p.mp.remaining-p.mp.finalValue);
      p.recoverMp(amount*2);
      if (L(21)) shield(min(excess*2,floor(.18*hp())));
      if (L(19)) addGu(p.battleSystem.entityB,take(p,2456,5));
      if (L(20)) {
        if (!bag.hadGeneral) put(p,2492,4);
        else if (bag.extension<2 && at(p,2512)) {extendGeneral(2);bag.extension++;}
      }
      bag.cool=true;
    }
    function extendGeneral(n) {
      for (const id of [2512,2513,2514]) if (at(p,id)) at(p,id).numRounds+=n;
    }
    hook(p,'breathe',function(original,args){
      bag.hadGeneral=!!at(p,2512);
      advance=!!Z(11) && bag.breaths++%3===0;
      return original.apply(this,args);
    });
    function finishBreath() {
      if (!bag.cool) return;
      bag.cool=false;
      const cd=p.usID2CD;
      const [id]=Object.keys(cd).map(Number).filter(k=>cd[k]>0 && p.getSkill(k)?.get('Type1')>=3)
        .sort((a,b)=>cd[b]-cd[a] || a-b);
      if (id) {cd[id]-=2;if (cd[id]<=0) delete cd[id];}
    }
    hook(p,'updateTurn',function(original,args){
      const result=original.apply(this,args);
      finishBreath();
      bag.turn++;bag.broken=false;bag.guHeal=0;
      if (stacks(2456,p.battleSystem.entityB)>=15) guHeal(4);
      return result;
    });
    function immune(s) {
      if (!bag.immune || !control(s) || s.caster===p) return false;
      bag.immune=false;bag.edict=true;
      if (L(18)) {
        clear(x=>x.Effect===25 && x.dataN[0]<0 || [2,20].includes(x.Effect) &&
          [7,12].includes(x.dataN[0]) && x.dataM[0]<0);
        bag.cleanUntil=bag.turn+3;
      }
      return true;
    }
    function tune(s,id) {
      switch(id) {
        case 2383: case 2311: case 2312: case 2314: {
          if (!input.levels[2]) break;
          if (id===2383) s._dn=[80+5*A(2)];
          s.trigger=function(){
            const low=bag.turn<bag.lockUntil?min(ratio(),bag.low):ratio();
            const pass=low<this.dataN[0]/100;
            for (const buff of this.dataM) {
              if (pass && !at(p,buff)) put(p,buff);
              else if (!pass) remove(p,buff);
            }
            this.add=pass;
          };
          break;
        }
        case 2384: if (B(2)) s._dn=[30+10*B(2)];break;
        case 2385: if (input.levels[4]) s.takeEffect=food;break;
        case 2324: s.numRounds=2+A(6);break;
        case 2387: s._dm=[[8,10,12,15][A(8)]];s.maxNumOverlap=5+B(8);break;
        case 2445: if (input.levels[11]) {s.takeEffect=breath;if (advance) s.takeRoundsEffect=()=>{};}break;
        case 2448: s._dn=[40+10*B(11)];break;
        case 2457: s._dm=[15+10*B(12)];break;
        case 2459: s._dn=[10+2*(input.levels[13]?A(13):A(19))];break;
        case 2463: s._dm=[2+(input.levels[13]?B(13):B(19))];break;
        case 2510: s._dm=[[25,35,45,60][B(15)]];break;
        case 2512: case 2513: case 2514:
          s.numRounds=bag.duration || 4+B(16);break;
        case 2738: s._dn=[2+B(17)];break;
        case 2754: s._dn=[6+A(17)];break;
        case 2755: if (A(18)||Z(18)) s._dn=[30-2*A(18)];break;
        case 2756: case 2757:
          if (input.levels[18]) {
            // Native Ef180 tests the raw roll inside dmgAlgorithm. Delay
            // these two triggers until the actual reduced hit arrives.
            if (B(18)) s._dn=[28-4*B(18)];
            s.apply=()=>{};
          }
          break;
      }
    }
    hook(p,'addStatusAtOnce',function(original,args) {
      const s=args[0],id=Number(s.id);
      if (immune(s)) {s.disposeSideEffects();return false;}
      if (id===2512 && input.levels[16]) {
        const extra=L(16) && !bag.general ? min(3,floor(stacks(2322)/4)) : 0;
        bag.general=true;
        bag.duration=(bag.early?2:4+B(16))+extra;
        if (at(p,id)) {extendGeneral(bag.duration);bag.duration=0;return true;}
      }
      tune(s,id);
      const added=s.numOverlap;
      const ok=original.apply(this,args);
      if (!ok) return ok;
      if (id===2512) bag.duration=0;
      if (id===2387) capped();
      if (separate && !opening && Object.hasOwn(other,id)) {
        other[id]=min(id===2459?8:10,other[id]+added);
        adjust(id);
      }
      if (id===2492 && Z(16) && stacks(id)>=12 && !bag.earlyUsed) {
        bag.earlyUsed=true; bag.early=true;
        put(p,2512);bag.early=false;
      }
      if (id===2492 && Z(16) && stacks(id)>=20 && !bag.fullWill) {
        bag.fullWill=true;
        // Consume this crossing once, leaving subsequent crossings to 2511.
        const originalTrigger=at(p,2511);
        if (originalTrigger) originalTrigger.isAdd=false;
        put(p,2512);
      }
      if (id===2487 && Z(15)) while (bag.credits<3 && stacks(id)>=(bag.credits+1)*3) {
        bag.credits++;extendPot();
      }
      return ok;
    });
    for (const target of [enemy,...forms]) hook(target,'addStatusAtOnce',function(original,args){
      const s=args[0],old=stacks(2456,this);
      const ok=original.apply(this,args);
      if (!ok) return ok;
      if (+s.id===2084 && Z(12) && bag.full) {
        if (!bag.firstStun) take(p,2456,5);
        bag.firstStun=false;
      }
      if (+s.id!==2456) return ok;
      const now=stacks(2456,this);
      if (now>old) guHeal((now-old)*2);
      if (Z(12) && now>=15 && !bag.full) {
        bag.full=true;bag.firstStun=true;take(p,2456,10);
      }
      if (now>old && action?.mine && !secondary && !action.twins && A(12)) {
        action.twins=true;
        if (roll([0,.35,.65,1][A(12)])) addGu(this,1);
      }
      return ok;
    });
    hook(p,'predictDmgObj',function(original,args) {
      const result=original.apply(this,args);
      if (direct && L(9) && result.hp<=0 && !bag.soup && bag.storage>0) {
        bag.soup=true;
        result.hp=min(p.hp.limit,p.hp.remaining+bag.storage+p.endlessExtraMP);
        bag.storage=0;
        result.aDmg=0;
      }
      return result;
    });
    hook(p,'applyDamage',function(original,args) {
      const before=p.sd.remaining,hit=direct;
      let truncated=false;
      if (hit && action) {
        action.received=true;
        if (input.levels[18]) {
          for (const id of [2756,2757]) {
            const effect=at(p,id);
            if (effect && args[0]*100>=hp()*effect.dataN[0])
              req('BattleUtils').triggerState(effect.dataM[0],p,p,action.skill._skillID);
          }
          const half=Z(18) && (action.truncated || L(27) && at(p,2510));
          const cap=floor(hp()*(30-2*A(18))/(half?200:100));
          if (args[0]>=cap) {
            truncated=args[0]>cap;
            if (action.truncated && truncated && L(22) && (action.gu || 0)<4) {
              addGu(action.actor,2);
              action.gu=(action.gu || 0)+2;
            }
            action.truncated=true;
            args[0]=cap;
          }
        }
      }
      const result=original.apply(this,args);
      lock(truncated && L(5));
      if (hit && p.hp.remaining>0 && before>0 && !p.sd.remaining && Z(17) && !bag.broken) {
        bag.broken=true;
        const full=L(26) && at(p,2510);
        let n=floor(hp()*(6+A(17))/(full?100:200));
        if (L(11)) {
          const spend=min(bag.storage,floor(hp()*.05));
          bag.storage-=spend;
          n+=spend*2;
        }
        shield(n);
        if (L(26) && !bag.potBonus) {bag.potBonus=true;extendPot();}
      }
      return result;
    });
    function dinner() {
      if (p.hp.remaining<=0 || !bag.storage) return;
      const amount=min(bag.storage,p.hp.limit-p.hp.remaining);
      bag.storage-=amount;
      p.heal(amount);
    }
    const canMove=(a,b)=>!a.isDead && !b.isDead && a.hp.remaining>0 && b.hp.remaining>0 &&
      !a.isFrozen && !a.hasEffectType(6) && !a.forbidden;
    function pursuit(skill,data,original,parried) {
      const bonuses=[];
      if (parried && L(8)) tmp(22,min(50,floor(p.pozhao.finalValue/2)),bonuses);
      try {
        const result=original.call(skill,data);
        if (Z(3) && !action.followed && canMove(p,skill._performer)) {
          action.followed=true;
          action.following=true;
          try {original.call(skill,data);} finally {action.following=false;}
        }
        return result;
      } finally {bonuses.forEach(f=>f());}
    }
    hook(p,'onDodge',function(original,args) {
      const result=original.apply(this,args);
      if (Z(6) && action && !action.mine) {
        if (action.substitute) {
          action.substitute=false;
          if (L(13)) {
            if (stacks(2387)>=5+B(8)) put(p,2322,3);
            else put(p,2387,2);
          }
          if (L(6) && !action.followed && canMove(p,action.actor)) {
            const data=p.getSkill(p.attackSkillEquipped);
            pursuit(action.skill,data,req('Skill').prototype.counterAtk,false);
          }
        } else if (!bag.firstDodge) {bag.firstDodge=true;bag.straw=1;}
      }
      return result;
    });
    function freeUltimate() {
      bag.free=true;
      for (const ds of Object.values(p.skills)) {
        if (!ds || ds.get('Type1')!==3 || Object.hasOwn(ds,'mpCost')) continue;
        const cost=Object.getOwnPropertyDescriptor(req('DataSkill').prototype,'mpCost').get;
        Object.defineProperty(ds,'mpCost',{configurable:true,get(){return bag.free?0:cost.call(this);}});
      }
    }
    function startAttack(c) {
      const {mine,normal,ultimate,undo}=c;
      lock();
      c.high=ratio()>.5 || bag.turn<bag.cleanUntil;
      c.low=ratio()<=.5 || bag.turn<bag.cleanUntil;
      c.general=!!at(p,2512);
      if (Z(20)) {
        if (c.high) tmp(38,5+B(20),undo);
        if (c.low) tmp(12,floor((10+5*A(20))/2),undo);
      }
      if (L(28) && at(p,2510)) tmp(22,[25,35,45,60][B(15)],undo);
      if (!mine) return;
      if (Z(9) && (at(p,1084) || normal && (bag.strength || bag.extra))) {
        c.palm=true;
        c.power=!!at(p,1084);
        const n=[30,45,60,80][A(9)];
        tmp(1,n,undo);
        tmp(22,(floor(n/10)-floor(n/20))*B(9)*2+(L(17)&&B(9)?10:0),undo);
      }
      if ((normal || ultimate && c.skill.feat.get('DamegePercent')) && bag.block) {
        c.block=bag.block;
        bag.block=0;
        tmp(22,c.block,undo);
        if (L(30) && c.high) tmp(38,10+5*A(20),undo);
      }
      if (ultimate) {
        c.free=bag.free;
        c.edict=bag.edict;
        if (Z(19) && listCount()>=10) {
          c.secret=true;
          const ignore=.4+(L(23) ? min(.3,.03*stacks(2463)) : 0)+(L(29) && c.high ? .15 : 0);
          const attr=c.skill._rival.defense,bonus=new Final(0,-ignore);
          attr.addFinalBonus(bonus);
          undo.push(()=>attr.removeFinalBonus(bonus));
        }
      }
    }
    function finishAttack(c) {
      if (!c.mine) {
        if (c.received) dinner();
        if (c.parried && Z(22)) {bag.block=min(50,floor(p.pozhao.finalValue/2));bag.retained=false;}
        return;
      }
      if (c.block) {
        if (L(24) && c.hit.size) {put(p,2459,2);put(p,2463,2);}
        if (L(30) && c.low && !bag.retained) {bag.retained=true;bag.block=c.block;}
      }
      if (c.normal && c.hit.size && c.palm) {
        if (!c.power) {
          if (bag.strength) bag.strength--;
          else bag.extra--;
        }
        if (L(15)) put(p,2387);
      }
      if (!c.ultimate) return;
      if (B(5) && !c.free && c.skill.mpCost>0) p.recoverMp(floor(c.skill.mpCost*B(5)/10));
      if (c.free) bag.free=false;
      if (c.edict) bag.edict=false;
      if (c.secret && c.hit.size) reduceList(L(29) && c.low?8:5);
      if (bag.capped) put(p,2322);
      if (Z(6) && c.skill._skillID===2005 && bag.straw===0 && bag.refills!==2) {
        bag.straw=1;bag.refills=(bag.refills || 0)+1;
      }
    }
    function landed(c,index) {
      if (c.hit.has(index)) return;
      c.hit.add(index);
      if (!c.normal) return;
      if (index>=3 && index<=4 && L(10)) food();
      if (c.hit.size===3) {
        if (L(12)) freeUltimate();
        if (L(25) && !c.general) put(p,2492,3);
      }
    }
    const game={
      performSkill(skill,args,original) {
        if (action || skill.itemID || skill.isPartentSkill || skill.dSkill.get('Type1')===4)
          return original.apply(skill,args);
        const c=action={skill,actor:skill._performer,mine:skill._performer===p,undo:[],hit:new Set(),
          normal:skill.dSkill.get('Type1')<3,ultimate:skill.dSkill.get('Type1')===3};
        try {
          startAttack(c);
          const result=original.apply(skill,args);
          finishAttack(c);
          return result;
        } finally {c.undo.forEach(f=>f());action=null;}
      },
      calculateAtk(skill,args,original) {
        if (!action?.mine || !action.normal || action.skill!==skill || !input.levels[14])
          return original.apply(skill,args);
        const result=original.apply(skill,args);
        if (action.extraRoll || !canMove(p,skill._rival)) return result;
        action.extraRoll=true;
        const n=p.numHits;
        try {
          p.numHits=1;
          const extra=()=>{if (canMove(p,skill._rival)) original.call(skill,0);};
          if (Z(14) && skill.btInfo.hits.length<3) extra();
          if (canMove(p,skill._rival) && skill.btInfo.hits.length<(Z(14)?4:3) &&
              (L(25) && action.general || roll(B(14)/5))) extra();
        } finally {p.numHits=n;}
        return result;
      },
      testParry(skill,args,original) {
        const result=original.apply(skill,args);
        if (result && action && skill._rival===p) action.parried=true;
        return result;
      },
      counterAtk(skill,args,original) {
        if (skill._rival===p && action?.parried && Z(3) && !action.followed)
          return pursuit(skill,args[0],original,true);
        return original.apply(skill,args);
      },
      testHit(ds,args,original) {
        const hit=original.apply(ds,args);
        if (hit && args[0]===p && bag.straw && action && !action.mine && !p.alwaysHit && !ds.mustHit &&
            ds.hitRate.finalValue<100 && !ds.owner.hasEffectType(260) && !(ds.owner.hasEffectType(274)&&ds.get('Type1')<3)) {
          action.substitute=true;bag.straw=0;return false;
        }
        return hit;
      },
      applyDamage(ds,args,original) {
        const c=action, previous=direct;
        direct=!!c && args[1]===p && ds.owner!==p && !args[4];
        const incoming=direct;
        const limit=p.dmgHPLimitMap[2755];
        if (incoming && input.levels[18]) delete p.dmgHPLimitMap[2755];
        const index=c?.skill.btInfo.hits.length;
        const mine=c?.mine && ds.owner===p && args[1]!==p && !args[4] && c.skill.dSkill===ds;
        if (mine && c.normal && index===2 && A(14)) args[0]=floor(args[0]*(5+A(14))/5);
        if (mine && c.ultimate) {
          const bonus=Z(5)?min(45,3*floor(p.endlessExtraMP/500))*(c.free?2:1):0;
          args[0]=floor(args[0]*(100+bonus+(c.edict?50:0))/100);
        }
        if (c?.following && ds.owner===p && !L(7)) args[0]=floor(args[0]*.7);
        try {
          const result=original.apply(ds,args);
          if (mine) landed(c,index);
          return result;
        } finally {
          direct=previous;
          if (incoming && limit!==undefined) p.dmgHPLimitMap[2755]=limit;
        }
      },
    };
    return function begin(bs) {
      games.set(bs,game);
      lock();
      if (Z(21)) {
        const gap=Math.abs(defense-penetration);
        const added=gap===0 ? (L(7)?16:8) : L(7)?min(90,gap):min(45,max(1,floor(gap/2)));
        if (defense<=penetration) tmp(10,added);
        if (defense>=penetration) tmp(22,added);
        if (L(17)) bag.extra=min(5,floor((min(defense,penetration)+added)/10));
      }
      if (A(16)) put(p,2492,A(16)*3);
      if (Z(13)) {
        opening=true;
        const last=input.carry;
        let total=0;
        for (const id of audioIDs) {
          const n=last?Math.ceil(last[id]/2):1;
          if (n) put(p,id,n);
          total+=n || 0;
        }
        if (L(14)) put(p,2324,min(3,last?.[2324] ?? 1));
        if (L(23)) for (const id of [2459,2463]) {
          other[id]=Math.ceil((last?.['other'+id] || 0)/2);
          adjust(id);
        }
        if (L(24) && total>=6) bag.block=min(50,floor(p.pozhao.finalValue/2));
        opening=false;
        bs.endlessCarry=()=>{
          const carry=Object.fromEntries(audioIDs.map(id=>[id,stacks(id)]));
          if (L(14)) carry[2324]=stacks(2324);
          if (linkedAudio && L(23)) for (const id of [2459,2463]) carry['other'+id]=other[id];
          return carry;
        };
      }
    };
  }
  const rules={prepare,permanent};
  if (typeof module!=='undefined' && module.exports) module.exports=rules;
  root.MapleEndlessPaths=rules;
})(globalThis);
