// The simulation runs at 20 ticks per second, like the game it follows. Health is counted in half hearts.
export const SIZE=40, HEIGHT=18, GOAL=10, SHIELD=3000, TICK=1/20, MAXHP=20
export const REACH=3, BLOCK_REACH=4.5
// Horizontal speed is 1.5 times the original's (walk 6.476, sprint 8.418, sneak 1.943 blocks a second). Jump and gravity are unchanged.
export const SPEED=1.5
export const tiers=['일반','고급','희귀','영웅','전설']
export const tint=['#dae4ed','#85ee7e','#4edaff','#d496ff','#ffcb39']
export const SWORD=[5,6,7,8,8]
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
export const height=()=>1.8
export function intersects(p,x,y,z) {
  return p.x+.3>x&&p.x-.3<x+1&&p.y+height(p)>y&&p.y<y+1&&p.z+.3>z&&p.z-.3<z+1
}
function bodyBox(p,x=p.x,y=p.y,z=p.z){
  return {min:[x-.3,y,z-.3],max:[x+.3,y+height(p),z+.3]}
}
function* solidCells(map,{min,max}){
  // Face contact is not overlap. Ignore floating-point error at voxel boundaries.
  const epsilon=1e-9
  for(let x=Math.floor(min[0]+epsilon);x<Math.ceil(max[0]-epsilon);x++)
    for(let y=Math.floor(min[1]+epsilon);y<Math.ceil(max[1]-epsilon);y++)
      for(let z=Math.floor(min[2]+epsilon);z<Math.ceil(max[2]-epsilon);z++)
        if(at(map,x,y,z))yield [x,y,z]
}
function sweepAxis(p,map,axis,distance){
  if(!distance)return 0
  const axisIndex=axis==='x'?0:axis==='y'?1:2
  const box=bodyBox(p),towardMax=distance>0
  const extent=towardMax?(axis==='y'?height(p):.3):(axis==='y'?0:-.3)
  const limit=towardMax?(axis==='y'?Infinity:SIZE):0
  let end=towardMax?Math.min(p[axis]+distance,limit-extent):Math.max(p[axis]+distance,limit-extent)
  const swept={min:box.min.slice(),max:box.max.slice()}
  const boundary=towardMax?swept.max:swept.min
  boundary[axisIndex]=end+extent
  for(const cell of solidCells(map,swept)){
    const contact=cell[axisIndex]+(towardMax?0:1)-extent
    if(towardMax&&p[axis]<=contact)end=Math.min(end,contact)
    if(!towardMax&&p[axis]>=contact)end=Math.max(end,contact)
  }
  const moved=end-p[axis]
  if(end!==p[axis]+distance)p['v'+axis]=0
  p[axis]=end
  return moved
}
function sneakMovement(p,map){
  const reduce=d=>Math.abs(d)<=.05?0:d-Math.sign(d)*.05
  const supported=(dx,dz)=>!solidCells(map,bodyBox(p,p.x+dx,p.y-1,p.z+dz)).next().done
  let x=p.vx,z=p.vz
  while(x&&!supported(x,0))x=reduce(x)
  while(z&&!supported(0,z))z=reduce(z)
  // Independent axes may each have support while their combined move crosses a corner.
  while(x&&z&&!supported(x,z)){x=reduce(x);z=reduce(z)}
  return [x,z]
}
// One 20 Hz tick of walking, sprinting, sneaking, jumping and falling. Returns the fall damage taken on landing.
// Original speeds are walk 4.317 b/s, sprint 5.612, sneak 1.295, all multiplied by SPEED; jump apex about 1.25 blocks; no fall damage up to 3 blocks.
export function step(p,i,map) {
  p.vx??=0;p.vy??=0;p.vz??=0;p.fall??=0
  const sneak=!!i.crouch,slow=p.using?.2:1,was=!!p.ground
  const forward=(+!!i.w)-(+!!i.s),right=(+!!i.d)-(+!!i.a),s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  if(!i.w)p.sprintLock=false
  const sprint=!!i.sprint&&forward>0&&!sneak&&!p.using&&!p.sprintLock
  p.sprint=sprint
  p.jumpTicks=i.jump?Math.max(0,(p.jumpTicks??0)-1):0
  if(was&&i.jump&&p.jumpTicks===0){
    p.vy=.42
    p.jumpTicks=10
    if(sprint){p.vx-=s*.2;p.vz-=c*.2}
  }
  const scale=.98*(sneak?.3:1)*slow,f=forward*scale,r=right*scale,d=f*f+r*r
  if(d>1e-7){
    const k=SPEED*(was?(sprint?.13:.1):(sprint?.026:.02))/Math.sqrt(Math.max(d,1))
    p.vx+=(r*c-f*s)*k;p.vz+=(-f*c-r*s)*k
  }
  const [dx,dz]=sneak&&was?sneakMovement(p,map):[p.vx,p.vz]
  const dy=p.vy
  const movedY=sweepAxis(p,map,'y',dy)
  const endX=p.x+dx,endZ=p.z+dz
  sweepAxis(p,map,'x',dx)
  sweepAxis(p,map,'z',dz)
  if(sprint&&(p.x!==endX||p.z!==endZ)){
    p.sprint=false
    p.sprintLock=true
  }
  p.ground=dy<0&&p.vy===0
  if(movedY<0)p.fall-=movedY
  let damage=0
  if(p.ground){
    damage=Math.max(0,Math.ceil(p.fall-3-1e-9))
    p.fall=0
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
export function eye(p){return [p.x,p.y+(p.crouch?1.54:1.62),p.z]}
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
