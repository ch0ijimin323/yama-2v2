import * as T from './three.module.js'
import * as art from './art.js'
import {SIZE,HEIGHT,BLOCK_REACH,terrain,at,trace,aim,eye,rng,tint} from './rules.js'

const BASE_FOV=70,SPRINT_FOV_SCALE=1.14,FULL_DRAW_FOV_SCALE=.84
const AVATAR_BODY_HEIGHT=1.8,AVATAR_MODEL_HEIGHT=22
const AVATAR_HURT_MS=500

const palette=['','#76bf45','#925735','#888897','#814b2b','#409834','#b56d58','#484563','#ff8ead','#ffc679','#88b93d']
function texture(){
  const canvas=document.createElement('canvas');canvas.width=176;canvas.height=16
  const g=canvas.getContext('2d'),r=rng(12)
  for(let n=1;n<11;n++){
    for(let x=0;x<16;x++)for(let y=0;y<16;y++){
      const grass=n===10&&y<3+Math.floor(r()*3)
      const col=new T.Color(palette[n===10?grass?1:2:n])
      let f=.86+r()*.25
      if(n===4)f+=Math.sin(x*3)*.14
      if(n===6&&(y%8===0||(x+(y>=8?8:0))%16===0))f=.58
      if((n===5||n===8)&&r()>.6)f*=.68
      g.fillStyle=col.multiplyScalar(f).getStyle()
      g.fillRect(n*16+x,y,1,1)
    }
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapLinearFilter
  return tex
}
function makeCrackTextures(){
  const list=[]
  for(let stage=0;stage<10;stage++){
    const c=document.createElement('canvas');c.width=32;c.height=32
    const g=c.getContext('2d'),r=rng(901)
    g.clearRect(0,0,32,32)
    const branches=3+Math.floor(stage*.8)
    const reach=4+stage*1.35
    g.lineCap='square'
    for(let b=0;b<branches;b++){
      let ang=(b/branches)*Math.PI*2+(r()-.5)*.55
      let x=16+(r()-.5)*2,y=16+(r()-.5)*2
      const segs=2+Math.floor(stage/2)
      for(let s=0;s<segs;s++){
        const step=(reach/segs)*(.75+r()*.5)
        const nx=x+Math.cos(ang)*step,ny=y+Math.sin(ang)*step
        g.strokeStyle='rgba(10,18,34,'+(0.55+stage*.04)+')'
        g.lineWidth=stage>6?2.2:1.5
        g.beginPath();g.moveTo(x,y);g.lineTo(nx,ny);g.stroke()
        g.strokeStyle='rgba(255,255,255,0.22)'
        g.lineWidth=.8
        g.beginPath();g.moveTo(x+1,y+1);g.lineTo(nx+1,ny+1);g.stroke()
        if(stage>=4&&r()<.45){
          const sub=ang+(r()<.5?.85:-.85)
          g.strokeStyle='rgba(10,18,34,0.65)';g.lineWidth=1.2
          g.beginPath();g.moveTo(nx,ny);g.lineTo(nx+Math.cos(sub)*step*.75,ny+Math.sin(sub)*step*.75);g.stroke()
        }
        ang+=(r()-.5)*.9;x=nx;y=ny
      }
    }
    const tex=new T.CanvasTexture(c)
    tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestFilter
    list.push(tex)
  }
  return list
}
const faces=[
 [1,0,0, [1,0,1,1,0,0,1,1,0,1,1,1]],
 [-1,0,0,[0,0,0,0,0,1,0,1,1,0,1,0]],
 [0,1,0,[0,1,1,1,1,1,1,1,0,0,1,0]],
 [0,-1,0,[0,0,0,1,0,0,1,0,1,0,0,1]],
 [0,0,1,[0,0,1,1,0,1,1,1,1,0,1,1]],
 [0,0,-1,[1,0,0,0,0,0,0,1,0,1,1,0]]
]
// Only surfaces facing air enter the geometry. Adjacent blocks share one atlas.
function geometry(map){
 const pos=[],uv=[],norm=[],colors=[],idx=[]
 for(let y=0;y<HEIGHT;y++)for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){
   const n=at(map,x,y,z);if(!n)continue
   for(const [a,b,c,v] of faces){
     if(at(map,x+a,y+b,z+c))continue
     const tile=n===1?(b===0?10:b===-1?2:1):n,start=pos.length/3
     for(let k=0;k<4;k++){
       const i=v[k*3],j=v[k*3+1],l=v[k*3+2]
       pos.push(x+i,y+j,z+l);norm.push(a,b,c)
       uv.push((tile+([1,2].includes(k)?.98:.02))/11,k<2?.02:.98)
       const shade=(b===1&&(at(map,x+i*2-1,y+1,z)||at(map,x,y+1,z+l*2-1)))?.72:1
       colors.push(shade,shade,shade)
     }
     idx.push(start,start+1,start+2,start,start+2,start+3)
   }
 }
 const g=new T.BufferGeometry()
 for(const [k,data,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',colors,3]])g.setAttribute(k,new T.Float32BufferAttribute(data,n))
 g.setIndex(idx);return g
}
function nameplate(info){
 const c=document.createElement('canvas');c.width=512;c.height=88
 const g=c.getContext('2d')
 g.fillStyle=info.team?'#bc253be6':'#1559bfe6';g.fillRect(0,0,512,88)
 g.textAlign='center';g.fillStyle='white';g.font='bold 46px sans-serif';g.fillText(info.name,256,60,470)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const s=new T.Sprite(new T.SpriteMaterial({map}))
 s.scale.set(1.96,.34,1);s.position.y=2.12;return s
}
function clear(group){
 group.traverse(o=>{
   if(!o.userData?.keepGeo)o.geometry?.dispose()
   if(!o.userData?.keepMap)o.material?.map?.dispose()
   o.material?.dispose()
   if(o.isInstancedMesh)o.dispose()
 })
 group.clear()
}
function fallbackItem(item){
 if(!item)return null
 if(item.k==='sword')return art.blade(tint[item.tier||0])
 const {box:b,finish}=art.cubeBatch()
 if(item.k==='bow'){
   b(0,5,1.2,1.3,3,1.4,'#8f542f');b(0,2.5,2.1,1.3,3.5,1.4,'#7a4424')
   b(0,-2.5,2.1,1.3,3.5,1.4,'#7a4424');b(0,-5,1.2,1.3,3,1.4,'#8f542f')
   b(0,0,2.6,1.6,2.8,1.8,'#4d2c1b');b(0,0,-.4,.45,11.5,.45,'#eef6ff')
 }else if(item.k==='pick'){
   b(0,2,0,1.3,12,1.4,'#723b25');b(0,8,0,8,2,2,'#5b849a')
   b(0,9,0,6,1,2,'#ccfaff');b(-4,7,0,2,2,2,'#354363');b(4,7,0,2,2,2,'#354363')
 }else if(item.k==='block'){
   b(0,2,0,7,7,7,palette[item.m]||'#b56d58');b(0,2,0,7.1,.35,7.1,'#6e433a')
 }else if(item.k==='apple'){
   b(0,2,0,5.2,5.2,5.2,'#ffcb39');b(0,2.4,0,5.6,3.8,4.2,'#ffe46b')
   b(0,5.3,0,1.1,1.8,1.1,'#6e4324');b(1.3,5.8,0,2,1,1.2,'#57c443')
 }else{
   return art.blade('#dae4ed')
 }
 return finish()
}
function buildHandModel(item){
 if(!item)return null
 const model=typeof art.itemModel==='function'?art.itemModel(item):fallbackItem(item)
 if(!model)return null
 const size=new T.Box3().setFromObject(model).getSize(new T.Vector3()).length()
 if(size>2)model.scale.multiplyScalar(.033)
 if(item.k==='bow')model.rotation.y=Math.PI
 return model
}
function buildArrow(){
 if(typeof art.arrowModel==='function'){
   const m=art.arrowModel()
   if(m){
     const size=new T.Box3().setFromObject(m).getSize(new T.Vector3()).length()
     if(size>2)m.scale.multiplyScalar(.045)
     return m
   }
 }
 const {box:b,finish}=art.cubeBatch()
 b(0,0,0,.05,.05,.65,'#9c6438')
 b(0,0,.35,.09,.09,.12,'#dce8f5')
 b(0,0,-.3,.14,.04,.14,'#ff6b6b')
 b(0,0,-.3,.04,.14,.14,'#fff5e6')
 return finish()
}
export function makeScene(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.autoClear=false
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(BASE_FOV,1,.035,160)
 const hands=new T.Scene(),nearCam=new T.PerspectiveCamera(62,1,.01,6)
 const equipped=new T.Group()
 hands.add(equipped,new T.HemisphereLight(0xffffff,0xffe1d5,2.25))
 const key=new T.DirectionalLight(0xfff6df,2.1);key.position.set(-.4,1,.55);hands.add(key)
 const resize=()=>{
   renderer.setSize(innerWidth,innerHeight,false)
   for(const camera of [cam,nearCam]){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
 }
 window.addEventListener('resize',resize);resize()
 const crackTex=makeCrackTextures()
 const crackGeo=new T.BoxGeometry(1.008,1.008,1.008)
 // The original's look speed at its default sensitivity (setting 0.5, shown as 100%): (0.5*0.6+0.2)^3 * 8 * 0.15 = 0.15 degrees per mouse count.
 const LOOK=(.5*.6+.2)**3*8*.15*Math.PI/180
 let yaw=0,pitch=0,ground,self,state,map,id,outline,slot=0,swing=0,hasSword=false,itemKey='',last=performance.now(),frame,resetCam=true,dirty=false,lastEnd=null,hurtAnim=0,hurtDir=1,walkPhase=0,walkAmp=0
 let wasDrawing=false
 const heroes=new Map(),drops=new Map(),arrows=new Map(),cracks=new Map(),rays=[]
 function stop(){
   cancelAnimationFrame(frame);clear(scene);clear(equipped)
   heroes.clear();drops.clear();arrows.clear();cracks.clear();rays.length=0
   state=null;self=null;itemKey='';dirty=false;lastEnd=null;hurtAnim=0;walkPhase=0;walkAmp=0;wasDrawing=false
   cam.fov=BASE_FOV;cam.updateProjectionMatrix()
 }
 function begin(match,local){
   stop();id=local;resetCam=true;slot=0;resize()
   scene.background=new T.Color('#80d5ff');scene.fog=new T.Fog('#b1e7ff',28,83)
   const dir=new T.DirectionalLight(0xfff3d8,2.15);dir.position.set(9,18,7)
   scene.add(dir,new T.HemisphereLight(0xfffcff,0xbac5eb,1.72))
   map=terrain(match.seed)
   ground=new T.Mesh(geometry(map),new T.MeshLambertMaterial({map:texture(),vertexColors:true}))
   scene.add(ground)
   const sky=art.cubeBatch(),rand=rng(match.seed)
   for(let n=0;n<66;n++){
     const x=rand()*120-40,z=rand()*120-40,y=18+rand()*8
     sky.box(x,y,z,6+rand()*8,1,5,0xffffff);sky.box(x+2,y+1,z,5,1,4,0xffffff)
   }
   for(let n=-6;n<=46;n+=3){
     for(const s of [-5,45]){
       const h=3+rand()*8
       sky.box(n,h/2,s,3,h,3,0x6c9aaf);sky.box(s,h/2,n,3,h,3,0x6c9aaf)
     }
   }
   for(const x of [1.5,38.5])for(const z of [16,24]){
     sky.box(x,6,z,.1,4,.1,0x674535);sky.box(x,7.45,z+.85,.1,1,1.7,x<20?0x2674ff:0xff3a4a)
   }
   scene.add(sky.finish())
   const fence=new T.GridHelper(40,40,0xf6fcff,0xd4f5ff)
   fence.material.transparent=true;fence.material.opacity=.13
   for(const x of [0,40]){
     const a=fence.clone();a.position.set(x,10,20);a.rotation.z=Math.PI/2;scene.add(a)
     const b=fence.clone();b.position.set(20,10,x);b.rotation.x=Math.PI/2;scene.add(b)
   }
   const edges=new T.EdgesGeometry(new T.BoxGeometry(1.01,1.01,1.01))
   outline=new T.LineSegments(edges,new T.LineBasicMaterial({color:0xffffff}));scene.add(outline)
   for(const p of match.players)if(p.id!==local){
     const {body:avatar,rightArm}=art.person(p.team)
     const bodyMaterials=[]
     avatar.traverse(mesh=>{if(mesh.isMesh)bodyMaterials.push(mesh.material)})
     const g=new T.Group(),shield=new T.Mesh(new T.SphereGeometry(1.18,12,8),new T.MeshBasicMaterial({color:0xffea5a,transparent:true,opacity:.25}))
     const sword=art.blade('#ffffff')
     avatar.scale.set(.082,AVATAR_BODY_HEIGHT/AVATAR_MODEL_HEIGHT,.082)
     avatar.rotation.y=Math.PI;shield.position.y=1
     sword.scale.setScalar(.034/.082);sword.position.set(0,-7.65,2.5)
     rightArm.add(sword)
     g.add(avatar,nameplate(p),shield)
     heroes.set(p.id,{g,avatar,rightArm,sword,shield,bodyMaterials,hurtUntil:0,flashing:false,hurt:0,
       swing:0,walkPhase:0,walkAmp:0,prev:null,next:null,span:50,serial:0})
     scene.add(g)
   }
   frame=requestAnimationFrame(draw)
 }
 function currentItem(p,s){
   if(p.bag?.slots)return p.bag.slots[s]??null
   if(s===0&&p.bag?.weapons?.[0])return {k:'sword',tier:p.bag.weapons[0].tier}
   if(s===1)return {k:'bow',arrows:20}
   if(s===2)return {k:'pick'}
   if(s===3)return {k:'block',m:p.bag?.material||6,n:p.bag?.blocks||0}
   if(s===4)return {k:'apple',n:p.bag?.heals||0}
   return null
 }
 function equip(){
   if(!self||self.dead)return
   const item=currentItem(self,slot)
   const k=slot+':'+self.serial+':'+JSON.stringify(item)
   if(k===itemKey)return
   itemKey=k;hasSword=item?.k==='sword';clear(equipped)
   const model=buildHandModel(item)
   if(model)equipped.add(model)
 }
 function removeCrack(pos){
   const mesh=cracks.get(pos)
   if(!mesh)return
   scene.remove(mesh);mesh.material.dispose();cracks.delete(pos)
 }
 function setCrack({pos,stage}){
   if(stage==null||stage<0){removeCrack(pos);return}
   const s=Math.max(0,Math.min(9,Math.floor(stage)))
   let mesh=cracks.get(pos)
   if(!mesh){
     const mat=new T.MeshBasicMaterial({map:crackTex[s],transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
     mesh=new T.Mesh(crackGeo,mat)
     mesh.userData.keepGeo=true;mesh.userData.keepMap=true
     const x=pos%SIZE,z=Math.floor(pos/SIZE)%SIZE,y=Math.floor(pos/(SIZE*SIZE))
     mesh.position.set(x+.5,y+.5,z+.5)
     scene.add(mesh);cracks.set(pos,mesh)
   }else{
     mesh.material.map=crackTex[s];mesh.material.needsUpdate=true
   }
 }
 function setState(s,p){
   if(!self||self.serial!==p.serial){resetCam=true;slot=Number.isInteger(p.selected)?p.selected:0}
   const now=performance.now()
   for(const q of s.players){
     if(q.id===id)continue
     const hero=heroes.get(q.id)
     if(!hero)continue
     if(hero.serial!==q.serial||q.dead)hero.hurtUntil=0
     else if(q.hurt>0&&(q.hurt>hero.hurt||q.hp<hero.hp||q.absorb<hero.absorb))hero.hurtUntil=now+AVATAR_HURT_MS
     hero.hurt=q.hurt;hero.hp=q.hp;hero.absorb=q.absorb
     const snap={x:q.x,y:q.y,z:q.z,yaw:q.yaw,t:now}
     if(!hero.next||hero.serial!==q.serial||q.dead||Math.hypot(q.x-hero.next.x,q.y-hero.next.y,q.z-hero.next.z)>3){
       hero.prev=snap;hero.next=snap;hero.span=50
     }else{
       hero.prev=hero.next;hero.next=snap
       hero.span=T.MathUtils.clamp(now-hero.prev.t,30,120)
     }
     hero.serial=q.serial
   }
   state=s;self=p;equip()
   const dropList=s.drops||[]
   for(const d of dropList){
     if(drops.has(d.id))continue
     const b=art.blade('#ffb714');b.scale.setScalar(.065);b.position.set(d.x,d.y,d.z)
     scene.add(b);drops.set(d.id,b)
   }
   for(const [k,b] of drops)if(!dropList.some(d=>d.id===k)){scene.remove(b);clear(b);drops.delete(k)}
   const arrowList=s.arrows||[]
   for(const a of arrowList){
     let entry=arrows.get(a.id)
     const snap={x:a.x,y:a.y,z:a.z,vx:a.vx||0,vy:a.vy||0,vz:a.vz||0,t:now}
     if(!entry){
       const mesh=buildArrow()
       mesh.position.set(a.x,a.y,a.z)
       if(Math.hypot(snap.vx,snap.vy,snap.vz)>.01)mesh.lookAt(a.x+snap.vx,a.y+snap.vy,a.z+snap.vz)
       scene.add(mesh)
       arrows.set(a.id,{mesh,prev:snap,next:snap,span:50})
     }else{
       entry.prev=entry.next;entry.next=snap
       entry.span=T.MathUtils.clamp(now-entry.prev.t,30,120)
     }
   }
   for(const [k,entry] of arrows)if(!arrowList.some(a=>a.id===k)){scene.remove(entry.mesh);clear(entry.mesh);arrows.delete(k)}
 }
 const pos=new T.Vector3()
 function draw(t){
   frame=requestAnimationFrame(draw)
   if(!self)return
   if(dirty){ground.geometry.dispose();ground.geometry=geometry(map);dirty=false}
   const dt=Math.min(.1,(t-last)/1000);last=t
   const f=1-Math.exp(-dt*24)
   pos.fromArray(eye(self))
   const prevCamX=cam.position.x,prevCamZ=cam.position.z
   cam.position.lerp(pos,resetCam?1:f)
   const hDist=resetCam?0:Math.hypot(cam.position.x-prevCamX,cam.position.z-prevCamZ)
   const hSpeed=dt>1e-4?hDist/dt:0
   walkPhase+=hDist*2.25
   walkAmp+=(Math.min(1,hSpeed/6.5)-walkAmp)*(1-Math.exp(-dt*14))
   hurtAnim=Math.max(0,hurtAnim-dt*4.2)
   const hurtRoll=Math.sin(hurtAnim*Math.PI)*.15*hurtDir
   cam.rotation.set(pitch,yaw,hurtRoll,'YXZ')
   const drawPct=self.draw||0,eatPct=self.eat||0
   const sprintFovScale=self.sprint?SPRINT_FOV_SCALE:1
   const drawFovScale=1-(1-FULL_DRAW_FOV_SCALE)*drawPct**2
   const targetFov=self.dead?BASE_FOV:BASE_FOV*sprintFovScale*drawFovScale
   if(wasDrawing&&!drawPct){
     cam.fov=BASE_FOV;cam.updateProjectionMatrix()
   }else if(Math.abs(cam.fov-targetFov)>.05){
     cam.fov+=(targetFov-cam.fov)*(1-Math.exp(-dt*12))
     cam.updateProjectionMatrix()
   }
   wasDrawing=drawPct>0
   const now=performance.now()
   for(const p of state.players){
     if(p.id===id)continue
     const hero=heroes.get(p.id)
     if(!hero)continue
     const {g,avatar,rightArm,sword,shield,prev,next}=hero
     g.visible=!p.dead;shield.visible=!!p.shield
     const flashing=now<hero.hurtUntil
     if(flashing!==hero.flashing){
       hero.flashing=flashing
       for(const material of hero.bodyMaterials){
         material.color.setHex(flashing?0xff655c:0xffffff)
         material.emissive.setHex(flashing?0x3c0405:0x000000)
       }
     }
     const pgx=g.position.x,pgz=g.position.z
     if(prev&&next){
       const u=resetCam?1:T.MathUtils.clamp((now-next.t)/hero.span,0,1)
       g.position.set(prev.x+(next.x-prev.x)*u,prev.y+(next.y-prev.y)*u,prev.z+(next.z-prev.z)*u)
       const dy=Math.atan2(Math.sin(next.yaw-prev.yaw),Math.cos(next.yaw-prev.yaw))
       g.rotation.y=prev.yaw+dy*u
     }else{
       g.position.set(p.x,p.y,p.z);g.rotation.y=p.yaw
     }
     const rd=resetCam?0:Math.hypot(g.position.x-pgx,g.position.z-pgz)
     if(rd<2){
       hero.walkPhase+=rd*2.4
       const rs=dt>1e-4?rd/dt:0
       hero.walkAmp+=(Math.min(1,rs/6)-hero.walkAmp)*(1-Math.exp(-dt*14))
     }else hero.walkAmp=0
     avatar.position.y=Math.abs(Math.sin(hero.walkPhase))*.095*hero.walkAmp
     hero.swing=Math.max(0,hero.swing-dt*4.2)
     const hs=p.blocking?0:Math.sin(hero.swing*Math.PI)
     const held=currentItem(p,p.selected||0)
     sword.visible=held?.k==='sword'
     if(p.blocking){
       rightArm.rotation.set(-1.28,0,.36,'ZXY')
       sword.rotation.set(1.24,0,-.87)
     }else{
       rightArm.rotation.set(-hs*1.3,0,0)
       sword.rotation.set(-.35,.12,.15)
     }
     avatar.rotation.x=-(p.crouch?.12:0)-hs*.26
     avatar.position.z=-hs*.22
   }
   for(const entry of arrows.values()){
     const {mesh,prev,next,span}=entry
     const u=T.MathUtils.clamp((now-next.t)/span,0,1)
     const rx=prev.x+(next.x-prev.x)*u,ry=prev.y+(next.y-prev.y)*u,rz=prev.z+(next.z-prev.z)*u
     mesh.position.set(rx,ry,rz)
     if(Math.hypot(next.vx,next.vy,next.vz)>.01)mesh.lookAt(rx+next.vx,ry+next.vy,rz+next.vz)
   }
   resetCam=false
   const seen=trace({...self,yaw,pitch},map,BLOCK_REACH)
   outline.visible=!!seen.block
   if(seen.block)outline.position.set(...seen.cell.map(x=>x+.5))
   for(const b of drops.values())b.rotation.y=t*.002
   for(let i=rays.length-1;i>=0;i--){
     const ray=rays[i]
     ray.material.opacity-=dt*6
     if(ray.material.opacity<=0){scene.remove(ray);clear(ray);rays.splice(i,1)}
   }
   swing=Math.max(0,swing-dt*4.6)
   const blocking=self.blocking&&hasSword,portrait=cam.aspect<1
   const sp=swing>0?1-swing:0
   const s1=Math.sin(sp*Math.PI),s2=Math.sin(Math.sqrt(sp)*Math.PI),s3=Math.sin(sp*sp*Math.PI)
   const bobX=Math.sin(walkPhase)*.026*walkAmp
   const bobY=-Math.abs(Math.cos(walkPhase))*.028*walkAmp+(1-walkAmp)*.004*Math.sin(t*.004)
   equipped.scale.setScalar(portrait?.72:1)
   let ex=(portrait?Math.max(.23,.42*cam.aspect):Math.min(.39,.29*cam.aspect))+bobX
   let ey=(portrait?-.46:-.32)+bobY
   let ez=portrait?-.82:-.74
   let erx=-.35,ery=-.28,erz=.27
   if(blocking){
     ex-=.15;ey+=.09;ez+=.04
     erx=-.42-s1*.3;ery=-.46;erz=1.08-s1*.14
   }else if(drawPct>0){
     const k=Math.min(1,drawPct)
     const q=k>.82?Math.sin(t*.075)*.006:0
     ex-=k*.05;ey+=k*.24+q;ez+=k*.16
     erx=-.35+(0.31)*k;ery=-.28+(0.42)*k;erz=.27*(1-k)+.02*k
   }else if(eatPct>0){
     const chew=Math.sin(t*.034)
     ex-=.16;ey+=.18+Math.abs(chew)*.065;ez+=.16
     erx+=.25+chew*.24;erz-=.18
   }else if(swing>0){
     // 1.8.8-style arc swing: sweeps across and rotates edge-on so the blade side profile shows vertically mid-arc
     ex-=s2*.26
     ey+=Math.sin(Math.sqrt(sp)*Math.PI*2)*.07-s1*.08
     ez-=s1*.18
     erx=-.35-s2*.78+s3*.24
     ery=-.28+s2*1.15
     erz=.27-s2*.25+s3*.42
   }
   equipped.rotation.set(erx,ery,erz)
   equipped.position.set(ex,ey,ez)
   renderer.clear();renderer.render(scene,cam)
   if(!self.dead){renderer.clearDepth();renderer.render(hands,nearCam)}
 }
 return {begin,stop,state:setState,look:(y,p)=>{yaw=y;pitch=p},
   turn:(x,y)=>{yaw-=x*LOOK;pitch=T.MathUtils.clamp(pitch-y*LOOK,-1.54,1.54)},
   direction:()=>({yaw,pitch}),select:i=>{slot=i;equip()},swipe:()=>{if(swing<.25)swing=1},
   block:({pos,value})=>{map[pos]=value;dirty=true;if(!value)removeCrack(pos)},
   crack:setCrack,
   hurt:dir=>{
     hurtAnim=1
     if(Array.isArray(dir)&&(dir[0]||dir[1])){
       const side=dir[0]*Math.cos(yaw)-dir[1]*Math.sin(yaw)
       hurtDir=side>=0?1:-1
     }else hurtDir=1
   },
   strike:m=>{
     if(!self)return
     if(m.id===id){
       if(m.end)lastEnd=m.end
       swing=1
       if(m.orb&&m.o&&m.end){
         const start=new T.Vector3(...m.o),end=new T.Vector3(...m.end)
         start.y-=.24
         const line=new T.Line(new T.BufferGeometry().setFromPoints([start,end]),new T.LineBasicMaterial({color:0xfff696,transparent:true}))
         scene.add(line);rays.push(line)
       }
       return
     }
     const hero=heroes.get(m.id)
     if(hero)hero.swing=1
     if(m.orb&&m.o&&m.end){
       const start=new T.Vector3(...m.o),end=new T.Vector3(...m.end)
       start.y-=.24
       const line=new T.Line(new T.BufferGeometry().setFromPoints([start,end]),new T.LineBasicMaterial({color:0xfff696,transparent:true}))
       scene.add(line);rays.push(line)
       return
     }
     let start,dir,len=1.5
     if(m.o&&m.end){
       start=new T.Vector3(...m.o)
       dir=new T.Vector3(...m.end).sub(start)
       len=Math.min(dir.length()||1,1.6)
       dir.normalize()
     }else if(hero){
       start=hero.g.position.clone();start.y+=1.45
       dir=new T.Vector3(-Math.sin(hero.g.rotation.y),0,-Math.cos(hero.g.rotation.y)).normalize()
     }else return
     const up=new T.Vector3(0,1,0),right=new T.Vector3().crossVectors(dir,up)
     if(right.lengthSq()<.01)right.set(1,0,0);else right.normalize()
     const mid=start.clone().addScaledVector(dir,len*.78);mid.y-=.25
     const pts=[-1,-.5,0,.5,1].map(s=>mid.clone().addScaledVector(right,s*.72).addScaledVector(up,.25-s*.32).addScaledVector(dir,(1-s*s)*.32))
     const arc=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xffffff,transparent:true}))
     scene.add(arc);rays.push(arc)
   },
   hit:(crit=false)=>{
     if(!self)return
     let pt=lastEnd
     if(!pt){
       const o=eye(self),d=aim({yaw,pitch})
       pt=[o[0]+d[0]*2.1,o[1]+d[1]*2.1,o[2]+d[2]*2.1]
     }
     const [x,y,z]=pt,r=crit?.48:.34
     const pts=[
       new T.Vector3(x-r,y-r,z),new T.Vector3(x+r,y+r,z),
       new T.Vector3(x-r,y+r,z),new T.Vector3(x+r,y-r,z),
       new T.Vector3(x,y-r,z-r),new T.Vector3(x,y+r,z+r),
       new T.Vector3(x,y+r,z-r),new T.Vector3(x,y-r,z+r)
     ]
     const spark=new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:crit?0xff7847:0xffdf58,transparent:true}))
     scene.add(spark);rays.push(spark)
     lastEnd=null
   }
 }
}
