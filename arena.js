import {randomInt,randomUUID} from 'node:crypto'
import {SIZE,terrain,SWORD,HARDNESS,NEEDS_PICK,REACH,BLOCK_REACH,step,equipment,intersects,index,inside,trace,targetDistance,aim,eye,height,SHIELD,GOAL,MAXHP} from './public/rules.js'
export const rooms=new Map()
const SWORD_BLOCK_SLOWS=true
const send=(s,m)=>{if(s?.readyState===1)s.send(JSON.stringify(m))}
const error=(s,text)=>send(s,{type:'error',text})
const clamp=(n,a,b)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):0
export function openPlayer(socket){
  return {id:randomUUID().slice(0,8),socket,room:null,team:0,ready:false,input:{}}
}
const roster=r=>r.players.map(({id,name,team,ready})=>({id,name,team,ready}))
function broadcast(r,m){
  for(const p of r.players)send(p.socket,m)
}
function lobby(r,notice=''){
  r.phase='lobby'
  broadcast(r,{type:'lobby',code:r.code,teamSize:r.teamSize??2,matchmaking:!!r.matchmaking,host:r.players[0].id,players:roster(r),notice})
}
export function leave(p){
  const r=p.room
  if(!r)return
  p.room=null
  r.players=r.players.filter(x=>x!==p)
  if(!r.players.length||r.practice){rooms.delete(r.code);return}
  if(r.matchmaking&&r.phase==='end')return
  if(r.matchmaking&&r.phase==='match'){
    rooms.delete(r.code)
    for(const player of r.players)player.room=null
    broadcast(r,{type:'matchmaking-ended'})
    return
  }
  r.players.forEach(x=>x.ready=false)
  lobby(r,p.name+' 님이 나갔습니다.')
}
const empty=()=>({slots:Array(9).fill(null),material:0})
function spawn(p,now){
  const side=p.room.players.filter(q=>q.team===p.team).indexOf(p)
  const offset=side===0?-.55:.55
  Object.assign(p,{x:p.team?36.5:3.5,z:20+(p.team?-offset:offset),y:4,yaw:p.team?Math.PI/2:-Math.PI/2,pitch:0,ground:true,
    vx:0,vy:0,vz:0,fall:0,jumpTicks:0,crouch:false,sprint:false,sprintLock:false,using:false,blocking:false,hp:MAXHP,absorb:0,absorbTicks:0,hurt:0,lastDamage:0,draw:0,eat:0,mine:null,mineDelay:0,
    regen:0,fx:0,placeCd:0,shield:now+(p.dummy?0:SHIELD),dead:0,input:{},atk:0,seenAtk:0,uses:0,seenUses:0,last:0,selected:0,serial:(p.serial||0)+1,bag:equipment(),lastHit:null})
}
export function begin(r,now){
  const seed=randomInt(1,0x7fffffff)
  Object.assign(r,{phase:'match',seed,map:terrain(seed),start:now+(r.practice?0:3000),score:[0,0],drops:[],dropId:0,arrows:[],arrowId:0})
  for(const p of r.players){p.kills=0;p.deaths=0;spawn(p,r.start)}
  broadcast(r,{type:'begin',players:roster(r),seed,practice:r.practice,matchmaking:!!r.matchmaking,teamSize:r.teamSize??2,start:r.start,now})
  snapshot(r,now)
}
const remaining=(t,now)=>Math.max(0,t-now)
function attackDamage(item){
  if(item?.k==='sword')return SWORD[item.tier]
  if(item?.k==='pick')return 4
  return 1
}
function snapshot(r,now) {
  const players=r.players.map(p=>({id:p.id,x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,hp:p.hp,maxHp:MAXHP,absorb:p.absorb,
    shield:remaining(p.shield,Math.max(now,r.start)),dead:remaining(p.dead,now),kills:p.kills,deaths:p.deaths,serial:p.serial,
    selected:p.selected,crouch:p.crouch,sprint:p.sprint,hurt:p.hurt,cool:1,blocking:p.blocking,
    draw:Math.min(1,p.draw/20),eat:p.eat/32,bag:p.bag}))
  const arrows=r.arrows.map(({id,x,y,z,vx,vy,vz})=>({id,x,y,z,vx,vy,vz}))
  broadcast(r,{type:'state',score:r.score,drops:r.drops,arrows,players,wait:remaining(r.start,now)})
}
// Compare rounded, defended damage before applying absorption.
function damage(r,t,amount,by,now,dir,crit=false){
  if(t.dead||r.phase!=='match')return false
  if(t.shield>now){send(by?.socket,{type:'protected'});return false}
  if(t.blocking&&by){
    const front=(t.x-by.x)*Math.sin(t.yaw)+(t.z-by.z)*Math.cos(t.yaw)
    if(front>1e-9)amount=(1+amount)*.5
  }
  amount=Math.max(1,Math.round(amount))
  const inGrace=t.hurt>0
  const applied=inGrace?amount-t.lastDamage:amount
  if(applied<=0)return false
  t.lastDamage=amount
  if(!inGrace)t.hurt=10
  let rest=applied
  if(t.absorb>0){const a=Math.min(t.absorb,rest);t.absorb-=a;rest-=a}
  t.hp=Math.max(0,t.hp-rest)
  if(by)t.lastHit={id:by.id,at:now}
  send(by?.socket,{type:'hit',value:applied,crit})
  send(t.socket,{type:'hurt',dir,value:applied})
  if(!t.hp)die(r,t,by||(t.lastHit&&now-t.lastHit.at<10000?r.players.find(q=>q.id===t.lastHit.id):null),now)
  return true
}
function die(r,t,by,now){
  cancelMine(r,t)
  t.dead=now+3000;t.deaths++;t.input={};t.draw=t.eat=0;t.mine=null;t.using=false;t.blocking=false;t.sprint=false;t.sprintLock=false
  const w=t.bag.slots.find(x=>x?.k==='sword'&&x.tier===4)
  if(w)r.drops.push({id:++r.dropId,x:t.x,y:t.y+.45,z:t.z,w,expires:now+30000})
  t.bag=empty()
  if(!by)return
  by.kills++
  r.score[by.team]++
  broadcast(r,{type:'kill',from:by.id,to:t.id})
  if(!r.practice&&r.score[by.team]>=GOAL) {
    r.phase='end';snapshot(r,now)
    broadcast(r,{type:'end',winner:by.team})
  }
}
function take(p,now){
  const r=p.room
  if(p.dead||now<r.start||p.next>now)return
  const j=r.drops.findIndex(d=>Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z)<2.3)
  if(j<0)return
  const w=r.drops[j].w,old=p.bag.slots[0]
  if(old?.k==='sword'&&old.tier===4){r.drops[j].w=old;r.drops[j].expires=now+30000}
  else r.drops.splice(j,1)
  p.bag.slots[0]={...w};p.selected=0;p.next=now+450
  send(p.socket,{type:'pickup',slot:0})
}
const inSpawnZone=(x,z)=>(x<6||x>=34)&&Math.abs(z-19.5)<4
function deny(p){
  if(p.denyCd>0)return
  p.denyCd=10;send(p.socket,{type:'denied'})
}
function findTarget(r,p){
  let dist=trace(p,r.map,REACH).dist,target
  for(const q of r.players){
    if(q.team===p.team||q.dead)continue
    const d=targetDistance(p,q)
    if(d<dist){dist=d;target=q}
  }
  return target
}
function melee(r,p,t,item,now){
  const crit=!p.ground&&p.vy<0&&p.fall>0
  const power=attackDamage(item)*(crit?1.5:1)
  const dx=t.x-p.x,dz=t.z-p.z,len=Math.hypot(dx,dz)||1
  const inGrace=t.hurt>0
  if(damage(r,t,power,p,now,[dx/len,dz/len],crit)&&!inGrace){
    t.vx=t.vx/2+dx/len*.4;t.vz=t.vz/2+dz/len*.4
    t.vy=Math.min(.4,t.vy/2+.4)
    if(p.sprint){
      t.vx-=Math.sin(p.yaw)*.5;t.vz-=Math.cos(p.yaw)*.5
      t.vy+=.1
      p.vx*=.6;p.vz*=.6;p.sprint=false;p.sprintLock=true
    }
  }
}
function mine(r,p,item){
  const res=trace(p,r.map,BLOCK_REACH)
  if(!res.block||HARDNESS[res.block]<0){cancelMine(r,p);return}
  const [x,y,z]=res.cell,pos=index(x,y,z)
  if(inSpawnZone(x,z)&&y<=3){cancelMine(r,p);deny(p);return}
  if(p.mine?.pos!==pos){cancelMine(r,p);p.mine={pos,prog:0,stage:-1,swing:0}}
  const m=p.mine,hasPick=item?.k==='pick',need=NEEDS_PICK[res.block]
  const ticks=Math.ceil((need&&!hasPick?100:30)*HARDNESS[res.block]/(need&&hasPick?6:1))
  m.prog+=1/Math.max(1,ticks)
  if(m.swing--<=0){m.swing=5;broadcast(r,{type:'strike',id:p.id})}
  if(m.prog>=1){
    r.map[pos]=0;p.mine=null;p.mineDelay=5
    broadcast(r,{type:'crack',pos,stage:-1});broadcast(r,{type:'block',pos,value:0})
    return
  }
  const stage=Math.floor(m.prog*10)
  if(stage!==m.stage){m.stage=stage;broadcast(r,{type:'crack',pos,stage})}
}
function cancelMine(r,p){
  if(p.mine)broadcast(r,{type:'crack',pos:p.mine.pos,stage:-1})
  p.mine=null
}
function place(r,p,item,now){
  const res=trace(p,r.map,BLOCK_REACH)
  if(!res.block||!inside(...res.prev)||r.players.some(q=>!q.dead&&intersects(q,...res.prev)))return
  const [x,y,z]=res.prev,pos=index(x,y,z)
  if(inSpawnZone(x,z)&&y<8){deny(p);return}
  if(r.map[pos])return
  r.map[pos]=item.m;p.placeCd=4
  if(!--item.n)p.bag.slots[p.selected]=null
  broadcast(r,{type:'block',pos,value:r.map[pos]});broadcast(r,{type:'strike',id:p.id})
}
function gaussian(rand){
  return Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand())
}
function shoot(r,p,item){
  const t=Math.min(1,p.draw/20),power=(t*t+t*2)/3
  if(power<.1||!item.arrows)return
  const d=aim(p),o=eye(p),speed=power*3
  const rand=r.rand??Math.random
  const [vx,vy,vz]=d.map(component=>(component+gaussian(rand)*.0075)*speed)
  const x=o[0]-Math.cos(p.yaw)*.16,z=o[2]-Math.sin(p.yaw)*.16
  item.arrows--
  r.arrows.push({id:++r.arrowId,x,y:o[1]-.1,z,vx,vy,vz,owner:p.id,team:p.team,power,age:0})
  broadcast(r,{type:'strike',id:p.id})
}
// Living players push each other apart like the original's entity collision (a soft nudge, not a wall).
function pushApart(r){
  const live=r.players.filter(p=>!p.dead)
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
    const a=live[i],b=live[j]
    if(a.y+height(a)<=b.y||b.y+height(b)<=a.y)continue
    let dx=b.x-a.x,dz=b.z-a.z
    let d=Math.max(Math.abs(dx),Math.abs(dz))
    if(d>=.8)continue
    if(d<.01){dx=i%2?.01:-.01;dz=0;d=.01}
    // Same shape as the original: normalise by the square root of the larger axis gap, scale by 0.05.
    d=Math.sqrt(d);const inv=Math.min(1/d,1)*.05,px=dx/d*inv,pz=dz/d*inv
    a.vx-=px;a.vz-=pz;b.vx+=px;b.vz+=pz
  }
}
function flyArrows(r,now){
  r.arrows=r.arrows.filter(a=>{
    const speed=Math.hypot(a.vx,a.vy,a.vz),n=Math.max(1,Math.ceil(speed/.25))
    for(let j=0;j<n;j++){
      a.x+=a.vx/n;a.y+=a.vy/n;a.z+=a.vz/n
      if(a.x<0||a.x>=SIZE||a.z<0||a.z>=SIZE||a.y<-5)return false
      if(r.map[index(Math.floor(a.x),Math.floor(a.y),Math.floor(a.z))]&&inside(Math.floor(a.x),Math.floor(a.y),Math.floor(a.z)))return false
      for(const q of r.players){
        if(q.team===a.team||q.dead)continue
        if(Math.abs(a.x-q.x)<.6&&Math.abs(a.z-q.z)<.6&&a.y>q.y-.3&&a.y<q.y+height(q)+.3){
          const owner=r.players.find(x=>x.id===a.owner),len=Math.hypot(a.vx,a.vz)||1
          const base=Math.ceil(speed*2),crit=a.power>=1
          const bonus=crit?Math.floor((r.rand??Math.random)()*(Math.floor(base/2)+2)):0
          if(damage(r,q,base+bonus,owner,now,[a.vx/len,a.vz/len],crit))return false
        }
      }
    }
    a.vx*=.99;a.vy=a.vy*.99-.05;a.vz*=.99
    return ++a.age<1200
  })
}
// Everything one living player does in one 50 ms tick.
function tick(r,p,now){
  const stale=now-p.last>600
  if(stale){p.input={};p.draw=0;p.eat=0;p.seenAtk=p.atk;p.seenUses=p.uses}
  const keys=p.input,item=p.bag.slots[p.selected]
  p.crouch=!!keys.crouch
  p.using=(SWORD_BLOCK_SLOWS&&p.blocking)||!!(keys.use&&((item?.k==='bow'&&item.arrows>0)||(item?.k==='apple'&&item.n>0)))
  const fall=step(p,keys,r.map)
  if(fall)damage(r,p,fall,null,now,[0,0])
  if(p.dead)return
  p.placeCd=Math.max(0,p.placeCd-1);p.denyCd=Math.max(0,(p.denyCd||0)-1)
  if(p.hp<MAXHP){
    if(++p.regen>=80){p.hp++;p.regen=0}
    if(p.fx>0&&p.fx%25===0)p.hp=Math.min(MAXHP,p.hp+1)
  }
  if(p.fx>0)p.fx--
  // Left button: attack whoever is in reach, otherwise dig.
  const clicked=p.atk>p.seenAtk
  if(clicked)p.seenAtk=p.atk
  const target=keys.hold||clicked?findTarget(r,p):null
  if(clicked){
    if(target)melee(r,p,target,item,now)
    broadcast(r,{type:'strike',id:p.id})
  }
  const miningReady=p.mineDelay===0
  if(!miningReady)p.mineDelay--
  if(keys.hold&&!target&&miningReady)mine(r,p,item)
  else if(p.mine)cancelMine(r,p)
  // Right button: place a block, draw the bow or eat the apple.
  const used=p.uses>p.seenUses
  if(used)p.seenUses=p.uses
  if(p.drawSlot!==undefined&&p.drawSlot!==p.selected){p.draw=0;p.eat=0}
  if(item?.k==='block'&&(used||keys.use)&&p.placeCd===0)place(r,p,item,now)
  if(item?.k==='bow'&&keys.use&&item.arrows>0){p.drawSlot=p.selected;p.draw=Math.min(60,p.draw+1)}
  else{
    if(!stale&&p.draw>=3&&item?.k==='bow')shoot(r,p,item)
    p.draw=0
  }
  if(item?.k==='apple'&&keys.use&&item.n>0){
    p.drawSlot=p.selected
    if(++p.eat>=32){
      p.eat=0;p.absorb=4;p.absorbTicks=2400;p.fx=100
      if(!--item.n)p.bag.slots[p.selected]=null
      send(p.socket,{type:'heal'})
    }
  }else p.eat=0
}
export function handle(p,msg,now=Date.now()){
  if(!msg||typeof msg!=='object')return
  const s=p.socket
  if(msg.type==='leave'){leave(p);return}
  if(['join','create','practice','matchmake'].includes(msg.type)&&!p.room){
    p.name=String(msg.name||'').trim().slice(0,12)||'플레이어'
    const teamSize=msg.teamSize===1?1:2
    const matchmaking=msg.type==='matchmake'
    let r
    if(msg.type==='join'){
      r=rooms.get(msg.code)
      if(!r||r.practice||r.matchmaking)return error(s,'방을 찾을 수 없어요. 코드를 확인해 주세요.')
      if(r.players.length>=2*(r.teamSize??2)||r.phase!=='lobby')return error(s,'이미 가득 찼거나 경기 중인 방이에요.')
    }else if(matchmaking){
      r=[...rooms.values()].find(room=>room.matchmaking&&room.phase==='lobby'&&room.teamSize===teamSize)
    }
    if(!r){
      let code
      do{code=String(randomInt(100000,1000000))}while(rooms.has(code))
      r={code,players:[],practice:msg.type==='practice',teamSize,matchmaking}
      rooms.set(code,r)
    }
    p.room=r;p.ready=false;p.team=r.players.filter(x=>!x.team).length>r.players.length/2?1:0
    r.players.push(p)
    send(s,{type:'self',id:p.id})
    if(r.practice){
      const dummy=openPlayer(null)
      Object.assign(dummy,{name:'연습 표적',team:1,dummy:true,room:r})
      r.players.push(dummy);begin(r,now)
      dummy.x=12.5;dummy.z=19.45;snapshot(r,now)
    }else if(matchmaking&&r.players.length===2*r.teamSize){
      const swap=randomInt(2)
      for(const player of r.players)player.team^=swap
      begin(r,now)
    }else lobby(r)
    return
  }
  const r=p.room
  if(!r)return
  const teamSize=r.teamSize??2
  if(r.phase==='lobby'){
    if(r.matchmaking)return
    if(msg.type==='ready')p.ready=!p.ready
    else if(msg.type==='team'){
      if(r.players.filter(x=>x.team!==p.team).length>=teamSize)return error(s,'상대 팀 자리가 가득 찼어요.')
      p.team=1-p.team;p.ready=false
    }else if(msg.type==='start'&&r.players[0]===p){
      if(r.players.length!==2*teamSize||!r.players.every(q=>q.ready))return error(s,'모든 참가자가 준비해야 해요.')
      return begin(r,now)
    }else return
    lobby(r);return
  }
  if(r.phase==='end'&&msg.type==='again'){
    if(r.matchmaking){
      leave(p)
      return handle(p,{type:'matchmake',name:p.name,teamSize},now)
    }
    r.players.forEach(q=>q.ready=false);lobby(r,'같은 방에서 다시 준비하세요.');return
  }
  if(r.phase!=='match'||p.dead||p.serial!==msg.serial)return
  if(msg.type==='input'){
    p.yaw=clamp(msg.yaw,-1e5,1e5);p.pitch=clamp(msg.pitch,-1.54,1.54)
    if(Number.isInteger(msg.slot)&&msg.slot>=0&&msg.slot<=8)p.selected=msg.slot
    p.input=msg.keys&&typeof msg.keys==='object'?msg.keys:{}
    p.atk=Number.isSafeInteger(msg.atk)?msg.atk:(p.atk||0)
    p.uses=Number.isSafeInteger(msg.uses)?msg.uses:(p.uses||0)
    if(!p.input.w)p.sprintLock=false
    p.last=now
  }else if(msg.type==='action'&&msg.mode==='take'){
    p.yaw=clamp(msg.yaw,-1e5,1e5);p.pitch=clamp(msg.pitch,-1.54,1.54)
    take(p,now)
  }
}
export function update(r,now,sendState=true){
  if(r.phase!=='match')return
  if(now>=r.start){
    r.drops=r.drops.filter(d=>d.expires>now)
    // Advance defensive state for every player before resolving damage.
    for(const p of r.players){
      p.hurt=Math.max(0,p.hurt-1)
      p.blocking=!!(!p.dead&&now-p.last<=600&&p.input.use&&p.bag.slots[p.selected]?.k==='sword')
      if(!p.dead&&p.absorbTicks>0&&--p.absorbTicks===0)p.absorb=0
    }
    for(const p of r.players){
      if(r.phase!=='match')break
      if(p.dead){
        if(now<p.dead)continue
        spawn(p,now)
        if(p.dummy){p.x=12.5;p.z=19.45}
      }
      tick(r,p,now)
    }
    if(r.phase==='match'){pushApart(r);flyArrows(r,now)}
  }
  if(sendState)snapshot(r,now)
}
