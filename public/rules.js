// The simulation runs at 20 ticks per second, like the game it follows. Health is counted in half hearts.
export const SIZE=40, HEIGHT=18, GOAL=10, SHIELD=3000, TICK=1/20, MAXHP=20
export const REACH=3, BLOCK_REACH=4.5
// Horizontal speed is 1.5 times the original's (walk 6.476, sprint 8.418, sneak 1.943 blocks a second). Jump and gravity are unchanged.
export const SPEED=1.5
export const tiers=['일반','고급','희귀','영웅','전설']
export const tint=['#dae4ed','#85ee7e','#4edaff','#d496ff','#ffcb39']
export const SWORD=[4,5,6,7,8]
export const blockNames=['공기','잔디','흙','바위','나무','잎','벽돌','기반암','꽃잎','모래']
// Break hardness per block id (-1 never breaks) and whether the block is slow to break without the pick.
export const HARDNESS=[0,.6,.5,1.5,2,.2,2,-1,.2,.5,.6]
export const NEEDS_PICK=[0,0,0,1,0,0,1,0,0,0,0]
export function equipment(random=Math.random) {
  const n=random(),tier=n<.4?0:n<.7?1:n<.9?2:n<.98?3:4
  const blocks=[4,3,6].map(m=>({k:'block',m,n:12+Math.floor(random()*9)}))
  return {slots:[{k:'sword',tier},{k:'bow',arrows:20+Math.floor(random()*11)},{k:'pick'},...blocks,{k:'apple',n:2},null,null],material:4}
}
export function rng(seed) {
  let n=seed|0
  return ()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296
}
export const index=(x,y,z)=>x+z*SIZE+y*SIZE*SIZE
export const inside=(x,y,z)=>x>=0&&x<SIZE&&z>=0&&z<SIZE&&y>=0&&y<HEIGHT
export function at(map,x,y,z) {
  return inside(x,y,z)?map[index(x,y,z)]:0
}
export function terrain(seed) {
  const m=new Uint8Array(SIZE*SIZE*HEIGHT),r=rng(seed),a=r()*6,b=r()*6
  const put=(x,y,z,v)=>{if(inside(x,y,z))m[index(x,y,z)]=v}
  // A half-turn symmetry gives both teams the same travel distances.
  for(let x=0;x<SIZE/2;x++)for(let z=0;z<SIZE;z++){
    const h=Math.abs(z-19.5)<2||x<6?3:3+Math.max(0,Math.round(1.15*Math.sin(x*.6+a)+Math.cos(z*.53+b)+.6*Math.sin(x*.4+z*.3)))
    for(let y=0;y<=h;y++){
      const v=y===0?7:y===h?1:y<h-1?3:2
      put(x,y,z,v);put(39-x,y,39-z,v)
    }
  }
  for(let i=0;i<38;i++){
    let x=2+Math.floor(r()*17),z=2+Math.floor(r()*36)
    if(Math.abs(z-19.5)<3 || (x<7&&Math.abs(z-20)<8))continue
    let y=1
    while(at(m,x,y,z))y++
    if(y>7)continue
    const pair=(u,v,w,c)=>{put(u,v,w,c);put(39-u,v,39-w,c)}
    if(i%3===0) {
      const leaf=r()<.32?8:5
      for(let k=0;k<4;k++)pair(x,y+k,z,4)
      for(let k=3;k<6;k++)for(let u=-2;u<=2;u++)for(let w=-2;w<=2;w++)
        if(Math.abs(u)+Math.abs(w)<(k===5?2:4))pair(x+u,y+k,z+w,leaf)
    }else for(let k=0;k<2;k++){pair(x,y+k,z,6);pair(x+1,y+k,z,6)}
  }
  return m
}
export const height=p=>p.crouch?1.5:1.8
export function intersects(p,x,y,z) {
  return p.x+.3>x&&p.x-.3<x+1&&p.y+height(p)>y&&p.y<y+1&&p.z+.3>z&&p.z-.3<z+1
}
function blocked(p,map,x=p.x,y=p.y,z=p.z){
  if(x<.3||z<.3||x>SIZE-.3||z>SIZE-.3||y<0)return true
  for(let a=Math.floor(x-.3);a<=Math.floor(x+.3);a++)
    for(let c=Math.floor(z-.3);c<=Math.floor(z+.3);c++)
      for(let b=Math.floor(y);b<=Math.floor(y+height(p));b++)if(at(map,a,b,c))return true
  return false
}
// One 20 Hz tick of walking, sprinting, sneaking, jumping and falling. Returns the fall damage taken on landing.
// Original speeds are walk 4.317 b/s, sprint 5.612, sneak 1.295, all multiplied by SPEED; jump apex about 1.25 blocks; no fall damage up to 3 blocks.
export function step(p,i,map) {
  p.vx??=0;p.vy??=0;p.vz??=0;p.fall??=0
  const sneak=!!i.crouch,slow=p.using?.2:1,was=!!p.ground
  const forward=(+!!i.w)-(+!!i.s),right=(+!!i.d)-(+!!i.a),s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  const sprint=!!i.sprint&&forward>0&&!sneak&&!p.using
  p.sprint=sprint
  if(was&&i.jump){
    p.vy=.42
    if(sprint){p.vx-=s*.2*SPEED;p.vz-=c*.2*SPEED}
  }
  const scale=.98*(sneak?.3:1)*slow,f=forward*scale,r=right*scale,d=f*f+r*r
  if(d>1e-7){
    const k=SPEED*(was?(sprint?.13:.1):(sprint?.026:.02))/Math.sqrt(Math.max(d,1))
    p.vx+=(r*c-f*s)*k;p.vz+=(-f*c-r*s)*k
  }
  // Sneaking stops a step that would leave the ground, as the original does.
  const slide=(axis,v)=>{
    if(!v)return
    const prev=p[axis];p[axis]+=v
    const wall=blocked(p,map)
    if(wall||(sneak&&was&&!blocked(p,map,p.x,p.y-.6,p.z))){p[axis]=prev;if(wall)p['v'+axis]=0}
  }
  slide('x',p.vx);slide('z',p.vz)
  const dy=p.vy,n=Math.max(1,Math.ceil(Math.abs(dy)/.4));let damage=0
  p.ground=false
  for(let j=0;j<n;j++){
    const prev=p.y;p.y+=dy/n
    if(blocked(p,map)){
      p.y=dy<0?Math.floor(prev+1e-6):prev
      if(dy<0){p.ground=true;damage=Math.max(0,Math.ceil(p.fall-3));p.fall=0}
      p.vy=0;break
    }
    if(dy<0)p.fall-=dy/n
  }
  p.vy=(p.vy-.08)*.98
  const friction=was?.546:.91
  p.vx*=friction;p.vz*=friction
  return damage
}
export function aim(p){
  const k=Math.cos(p.pitch)
  return [-Math.sin(p.yaw)*k,Math.sin(p.pitch),-Math.cos(p.yaw)*k]
}
export function eye(p){return [p.x,p.y+(p.crouch?1.27:1.62),p.z]}
export function trace(p,map,range){
  const dir=aim(p),o=eye(p),cell=o.map(Math.floor),sg=dir.map(Math.sign)
  const delta=dir.map(d=>d?Math.abs(1/d):Infinity)
  const edge=dir.map((d,k)=>d?Math.abs((cell[k]+(d>0?1:0)-o[k])/d):Infinity)
  let prev=cell.slice(),dist=0
  while(dist<=range) {
    const block=at(map,...cell)
    if(block)return {cell,prev,dist,block}
    const j=edge.indexOf(Math.min(...edge))
    dist=edge[j];prev=cell.slice();cell[j]+=sg[j];edge[j]+=delta[j]
  }
  return {dist:range}
}
export function targetDistance(p,t) {
  const o=eye(p),d=aim(p)
  let near=0,far=Infinity
  const half=height(t)/2+.1
  for(const [i,x,r] of [[0,t.x,.4],[1,t.y+half-.1,half],[2,t.z,.4]]) {
    if(Math.abs(d[i])<1e-8){if(Math.abs(x-o[i])>r)return Infinity;continue}
    let a=(x-r-o[i])/d[i],b=(x+r-o[i])/d[i]
    near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
  }
  return near<=far?near:Infinity
}
