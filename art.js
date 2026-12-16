import * as T from './three.module.js'
import {rng, tint} from './rules.js'
const blockPalette=['','#76bf45','#925735','#888897','#814b2b','#409834','#b56d58','#484563','#ff8ead','#ffc679']
export function cubeBatch(){
  const data=[],matrix=new T.Matrix4(),color=new T.Color()
  function box(x,y,z,w,h,d,c){
    matrix.makeScale(w,h,d).setPosition(x,y,z)
    data.push([matrix.clone(),new T.Color(c)])
  }
  function finish(){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),data.length)
    data.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  return {box,finish}
}
export function fox(team=0){
  const {box:b,finish}=cubeBatch()
  const fur='#fa7924',light='#ffae3c',ink='#251e31',cream='#fff4d6'
  const coat=team?'#e8243b':'#1a75ff',dark=team?'#8c1228':'#143a8a',edge=team?'#ff6b8b':'#3ce6ff',emblem=team?'#ffe259':'#ffffff'
  // The model faces positive Z. Dimensions are in pixel units.
  b(0,15,0,11,8,9,fur);b(0,18.7,0,10.2,.7,8.2,light)
  // Team headband, forehead crest, and trailing back ribbons for 360-degree team recognition
  b(0,17.45,0,11.4,1.55,9.4,coat);b(0,18.3,0,11.5,.42,9.5,edge)
  b(0,17.55,4.82,2.7,1.65,.42,dark);b(0,17.6,5.02,1.45,.95,.28,emblem)
  b(0,17.45,-4.9,2.8,1.7,.7,dark)
  b(-1.3,16.1,-5.35,1.55,2.7,.65,coat);b(-1.9,14.5,-5.75,1.4,1.9,.6,edge)
  b(1.3,16.4,-5.3,1.45,2.3,.65,edge);b(1.8,15.0,-5.7,1.3,1.6,.6,coat)
  // Face and muzzle (staggered Z to prevent coplanar z-fighting)
  b(0,12,4.45,9.8,2,.42,cream);b(0,13,5.05,5,2.6,2,cream);b(0,14.2,6.05,2,1.3,.9,ink)
  b(0,12.7,6.12,.6,.55,.2,'#753342')
  for(const s of [-1,1]){
    b(4*s,20.2,.1,3,3.8,3,ink);b(4*s,19.15,.1,3.35,.95,3.35,coat)
    b(4*s,19.9,1.7,2,2.6,.35,fur);b(4*s,19.65,2,1,1.6,.3,'#873432')
    b(4.5*s,13.5,4.58,2,1.5,.42,cream);b(5.06*s,13,1.95,1.15,3,4.7,cream)
    b(3*s,15.2,4.66,1.6,2.45,.42,ink);b(2.7*s,15.85,4.92,.6,.65,.16,'white')
    b(4*s,14,4.82,1.2,.65,.28,'#ff8055')
    // Legs and team-trimmed boots
    b(2*s,2.45,s*.4,3.3,4.9,3.6,'#233451')
    b(2*s,1.15,.55+s*.4,3.55,2.3,4.6,'#332b40')
    b(2*s,1.95,.55+s*.4,3.72,.8,4.72,edge);b(2*s,2.65,.55+s*.4,3.65,.55,4.65,coat)
    // Arms, team pauldrons, and cuffs
    b(s*5,8,0,2.9,4.8,4.1,coat);b(s*5.2,9.7,0,3.4,1.9,4.7,dark);b(s*5.35,10.65,0,3.2,.65,4.4,edge)
    b(s*5,6,1.1,2.8,2.7,3.5,ink);b(s*5,6.95,1.1,3.0,.75,3.7,edge)
  }
  // Torso tunic, chest/back team panels, belt, scarf, and tail
  b(0,7.5,0,7.4,6.1,5.0,coat);b(0,7.1,2.58,4.8,4.1,.4,dark);b(0,7.6,2.78,2.2,1.6,.22,emblem)
  b(0,7.5,-2.58,5.4,4.6,.42,dark);b(0,7.7,-2.78,3.2,2.4,.24,edge)
  b(0,5,0,7.6,1.5,5.2,'#462f35');b(0,5,2.7,2.2,1.6,.45,'#ffc93b')
  b(0,10.1,0,9.0,2.5,6.4,edge);b(0,9.1,3.05,7.2,1.55,.9,coat)
  b(-1,8.4,3.42,3.1,1.8,.7,edge)
  b(4.1,10,-4.1,6.1,2.4,2.1,coat);b(8.1,11,-5.1,4.2,2.3,2.1,edge);b(11.1,12,-5.1,3.1,2.0,2.1,coat)
  b(4,5,-4,5,3,3,fur);b(7.35,6,-4.08,3.4,2.85,2.85,cream)
  return finish()
}
// A blocky person built to the same proportions as the original's player (head 8, torso 8x12x4, limbs 4x12x4 in a
// 32 tall body). The look is Yama's own: team-colour tunic and headband, charcoal hair, slate trousers.
export function person(team=0){
  const {box:b,finish}=cubeBatch()
  const coat=team?'#e8243b':'#1a75ff',dark=team?'#8c1228':'#143a8a',edge=team?'#ff6b8b':'#3ce6ff',emblem=team?'#ffe259':'#ffffff'
  const skin='#f0c9a0',shade='#d9a97c',hair='#2b2735',ink='#251e31',trouser='#2d3a52',boot='#332b40'
  const rightArm=new T.Group()
  const u=.6875 // one original pixel in model units, so 32 pixels are about 22 units
  // The model faces positive Z.
  for(const s of [-1,1]){
    b(2*u*s,6*u,0,4*u,12*u,4*u,trouser)                                  // legs
    b(2*u*s,1.5*u,.25*u,4.2*u,3*u,4.5*u,boot);b(2*u*s,3.1*u,.25*u,4.3*u,.7*u,4.6*u,edge)
    const arm=s===-1?cubeBatch():null
    const box=arm?.box??b
    const x=arm?0:6*u*s,y=arm?24:0
    box(x,(18-y)*u,0,4*u,12*u,4*u,coat)
    box(x,(24.2-y)*u,0,4.3*u,2.6*u,4.3*u,dark)
    box(x,(12.6-y)*u,0,4.2*u,2.8*u,4.2*u,skin)
    box(x,(15.2-y)*u,0,4.3*u,.8*u,4.3*u,edge)
    if(arm){
      rightArm.position.set(6*u*s,24*u,0)
      rightArm.add(arm.finish())
    }
  }
  b(0,18*u,0,8*u,12*u,4*u,coat)                                           // torso
  b(0,12.8*u,0,8.3*u,1.6*u,4.3*u,'#462f35');b(0,12.8*u,2.2*u,2*u,1.4*u,.4*u,'#ffc93b') // belt and buckle
  b(0,19*u,2.1*u,4.4*u,3.6*u,.3*u,dark);b(0,19.4*u,2.28*u,2*u,1.6*u,.2*u,emblem)      // chest panel and emblem
  b(0,19*u,-2.1*u,5*u,5*u,.3*u,dark);b(0,19.4*u,-2.28*u,2.6*u,2.4*u,.2*u,edge)        // back panel
  // Head: skin, charcoal hair on top and back, team headband, simple face.
  b(0,28*u,0,8*u,8*u,8*u,skin)
  b(0,31.2*u,-.2*u,8.4*u,2.2*u,8.4*u,hair);b(0,28.6*u,-3.6*u,8.4*u,5*u,1.2*u,hair)
  b(0,29.6*u,0,8.7*u,1.7*u,8.7*u,coat);b(0,30.3*u,0,8.8*u,.4*u,8.8*u,edge)
  b(0,29.6*u,4.45*u,2.6*u,1.4*u,.3*u,emblem)
  for(const s of [-1,1]){
    b(2*u*s,27.2*u,4.03*u,1.9*u,1.7*u,.3*u,'#ffffff');b(2.4*u*s,27.1*u,4.2*u,1*u,1.4*u,.25*u,ink)
    b(2*u*s,25.4*u,4.03*u,1.3*u,.7*u,.3*u,shade)
  }
  b(0,26.2*u,4.1*u,1.2*u,1.4*u,.4*u,shade);b(0,24.9*u,4.05*u,2.6*u,.5*u,.3*u,'#a15a4a')
  const body=new T.Group()
  body.add(finish(),rightArm)
  return {body,rightArm}
}
export function blade(color='#42f7fb'){
  const {box:b,finish}=cubeBatch()
  const key=String(color||'').toLowerCase()
  const isLegend=key==='#ffcb39'||key==='#ffb714'
  const isEpic=key==='#d496ff'
  const isCommon=key==='#dae4ed'
  const isUncommon=key==='#85ee7e'

  if(isLegend){
    // Legendary Royal Sunfire Greatsword: unmistakable silhouette in hand and as a ground drop
    b(0,-1.2,0,1.45,5.4,1.4,'#5c1931')
    b(0,-.2,0,1.7,.65,1.65,'#ffcb39');b(0,-2.1,0,1.7,.65,1.65,'#ffcb39')
    // Crowned starburst pommel
    b(0,-3.55,0,2.7,1.7,2.0,'#ffaa14');b(0,-3.7,0,1.4,2.4,2.25,'#fff4a3')
    // Winged golden crossguard
    b(0,1.6,0,7.8,1.55,1.9,'#8a3b0c');b(0,2.15,0,8.2,1.0,2.1,'#ffcb39')
    for(const s of [-1,1]){
      b(s*3.9,3.15,0,1.4,2.1,1.75,'#ffaa14');b(s*4.35,4.15,0,1.05,1.5,1.45,'#fff4a3')
      b(s*2.35,2.2,.98,1.1,1.1,.42,'#ff5a1f');b(s*2.35,2.2,-.98,1.1,1.1,.42,'#ff5a1f')
    }
    b(0,2.3,0,2.6,2.6,2.35,'#ff9414');b(0,2.3,1.2,1.5,1.5,.35,'#fffce0');b(0,2.3,-1.2,1.5,1.5,.35,'#fffce0')
    // Broad radiant greatsword blade with solar flare ribs & spear crown tip
    b(0,9.0,0,3.9,12.2,.95,'#8a3b0c')
    b(-1.05,9.1,0,1.25,11.6,1.12,'#ffcb39');b(1.05,9.1,0,1.25,11.6,1.12,'#ffaa14')
    b(0,9.2,0,1.2,12.1,1.3,'#fffbe0')
    // Distinctive glowing side flares along the blade
    for(const s of [-1,1]){
      b(s*2.35,5.3,0,1.15,1.35,1.15,'#ffcb39');b(s*2.2,9.2,0,1.0,1.25,1.15,'#fff4a3')
    }
    b(0,15.3,0,2.5,2.1,1.0,'#8a3b0c');b(0,15.5,0,1.65,2.3,1.2,'#ffcb39');b(0,16.3,0,.95,1.8,1.35,'#fffbe0')
    return finish()
  }

  if(isEpic){
    // Epic Amethyst Blade: flared obsidian-violet guard & twin energy edges
    b(0,-1,0,1.3,5,1.25,'#2f1c47');b(0,-3.1,0,2.2,1.5,1.8,'#c07eff');b(0,-3.1,0,1.1,2.0,2.0,'#f2dcff')
    b(0,1.55,0,6.6,1.35,1.7,'#261742');b(0,2.05,0,6.8,.85,1.85,'#d496ff')
    for(const s of [-1,1])b(s*3.45,2.75,0,1.1,1.4,1.5,'#e9c7ff')
    b(0,2.15,0,2.1,2.1,2.0,'#46226e');b(0,2.15,1.04,1.2,1.2,.3,'#f5e0ff');b(0,2.15,-1.04,1.2,1.2,.3,'#f5e0ff')
    b(0,8.2,0,3.3,10.8,.9,'#22143a');b(0,13.9,0,1.7,1.9,.95,'#22143a')
    b(-.78,8.3,0,1.05,10.2,1.05,'#f4e6ff');b(.78,8.3,0,1.05,10.2,1.05,color)
    b(0,8.2,0,.75,9.6,1.15,'#3d1d63');b(0,13.9,0,.95,2.0,1.15,color)
    for(const s of [-1,1])b(s*1.85,6.2,0,.65,1.1,1.05,color)
    return finish()
  }

  if(isCommon){
    // Common Iron Sword: clean humble steel silhouette
    b(0,-1,0,1.2,4.8,1.15,'#5c3b2e');b(0,-3,0,1.9,1.25,1.5,'#7b8a9c')
    b(0,1.45,0,5.2,1.2,1.5,'#38465c');b(0,1.9,0,5.0,.65,1.65,'#98a8bc')
    b(0,1.8,.85,1.5,1.5,.35,'#64748b')
    b(0,7.2,0,2.7,9.2,.85,'#253347');b(0,12.1,0,1.3,1.4,.85,'#253347')
    b(-.48,7.3,0,.92,8.7,.96,'#edf4fa');b(.48,7.3,0,.92,8.7,.96,'#b7c7d6')
    b(0,11.9,0,.72,1.4,1.02,'#dae4ed')
    return finish()
  }

  // Uncommon (Emerald) & Rare (Star-Sapphire / default Hero)
  const grip=isUncommon?'#294436':'#35254d'
  const guardTop=isUncommon?'#e3a936':'#ffcf39'
  const edgeBg=isUncommon?'#163b2d':'#173558'
  const len=isUncommon?9.8:10.4
  b(0,-1,0,1.25,5,1.2,grip);b(0,-3,0,2.05,1.4,1.7,'#ffac29')
  b(0,1.5,0,6.0,1.3,1.65,'#3d2b40');b(0,2.0,0,6.1,.8,1.8,guardTop)
  b(0,2.1,0,2.05,2.05,1.95,'#2c243b');b(0,2.1,1.02,1.25,1.25,.35,color);b(0,2.1,-1.02,1.25,1.25,.35,color)
  b(0,2.7+len/2,0,3.05,len,.9,edgeBg);b(0,2.9+len,0,1.45,1.7,.9,edgeBg)
  b(-.55,2.85+len/2,0,1.02,len-.45,1.02,'#f3ffff');b(.55,2.85+len/2,0,1.02,len-.45,1.02,color)
  b(0,2.75+len,0,.85,1.75,1.12,color)
  return finish()
}
export function itemModel(item){
  if(!item)return null
  if(item.k==='sword')return blade(tint[item.tier]||tint[0])
  const {box:b,finish}=cubeBatch()
  if(item.k==='bow'){
    // Yama Crescent Star-Bow: warm arched limbs, gold end-caps, cyan core, taut string & notched arrow
    b(0,3.5,1.4,1.5,3.2,1.5,'#252a48')
    b(0,3.5,2.25,1.2,1.2,.45,'#4edaff')
    for(const s of [-1,1]){
      b(0,3.5+s*2.5,1.0,1.4,2.6,1.4,'#8f4e2d')
      b(0,3.5+s*4.8,.0,1.3,2.5,1.35,'#753e24')
      b(0,3.5+s*6.6,-1.25,1.2,1.9,1.3,'#5c2f1b')
      b(0,3.5+s*7.5,-2.1,1.45,1.1,1.45,'#ffcb39')
    }
    // Taut bowstring
    b(0,3.5,-2.1,.32,14.6,.32,'#fff2c2')
    // Notched arrow ready across the riser
    b(.75,3.5,.8,.55,.55,7.4,'#c9894b')
    b(.75,3.5,4.9,1.25,1.25,1.5,'#64f0ff');b(.75,3.5,5.8,.75,.75,1.0,'#f2ffff')
    b(.75,3.5,-2.5,1.45,.35,1.5,'#ff5e78');b(.75,3.5,-2.5,.35,1.45,1.5,'#fff5d6')
    return finish()
  }
  if(item.k==='pick'){
    // Yama Crystal Voxel Pickaxe: wood handle, gold collar, sweeping cyan-steel twin-bevel head
    b(0,1.5,0,1.35,12.2,1.35,'#754128')
    b(0,-2.6,0,1.55,3.2,1.55,'#3d2432');b(0,-4.4,0,1.95,1.2,1.95,'#ffba33')
    b(0,7.8,0,2.4,2.4,2.3,'#ffcb39');b(0,7.8,0,1.4,2.6,2.5,'#253859')
    b(0,8.2,0,7.4,1.9,1.7,'#2d4a6e');b(0,9.1,0,6.6,.9,1.85,'#46dcff')
    for(const s of [-1,1]){
      b(s*4.3,7.35,0,2.1,1.75,1.65,'#2d4a6e');b(s*4.5,8.05,0,2.0,.85,1.8,'#46dcff')
      b(s*5.9,6.0,0,1.8,2.1,1.5,'#46dcff');b(s*6.45,5.2,0,1.2,1.4,1.65,'#ecfeff')
    }
    return finish()
  }
  if(item.k==='block'){
    const m=item.m??4
    const col=blockPalette[m]||'#888897'
    if(m===1){
      b(0,1.5,0,6.8,5.4,6.8,'#925735');b(0,4.6,0,7.0,1.8,7.0,'#76bf45')
      b(0,3.4,3.48,5.2,.9,.22,'#76bf45');b(3.48,3.4,0,.22,.9,5.2,'#76bf45')
    }else if(m===6){
      b(0,2.2,0,6.8,6.8,6.8,col)
      b(0,2.2,0,7.0,.45,7.0,'#6e433a');b(0,4.4,0,7.0,.4,7.0,'#6e433a');b(0,0.0,0,7.0,.4,7.0,'#6e433a')
      b(1.4,3.3,0,.4,2.1,7.0,'#6e433a');b(-1.4,1.1,0,.4,2.1,7.0,'#6e433a')
    }else if(m===4){
      b(0,2.2,0,6.8,6.8,6.8,col);b(0,5.62,0,5.4,.2,5.4,'#a86e44')
      for(const x of [-2.1,0,2.1])b(x,2.2,3.45,.65,6.4,.18,'#5c331c')
      for(const z of [-2.1,0,2.1])b(3.45,2.2,z,.18,6.4,.65,'#5c331c')
    }else if(m===3){
      b(0,2.2,0,6.8,6.8,6.8,col)
      b(-1.4,3.5,3.45,2.4,1.8,.2,'#a4a5b5');b(1.5,1.0,3.45,2.2,2.0,.2,'#6a6b7c')
      b(3.45,3.0,-1.0,.2,2.2,2.5,'#6a6b7c');b(0,5.62,0,5.6,.18,5.6,'#9e9fb0')
    }else{
      b(0,2.2,0,6.8,6.8,6.8,col);b(0,5.62,0,5.8,.18,5.8,'#ffffff')
    }
    return finish()
  }
  if(item.k==='apple'){
    // Yama Golden Star-Apple: tapered faceted golden fruit (clearly distinct from square blocks), stem & emerald leaf
    b(0,2.5,0,5.0,4.2,5.0,'#ffd236')
    b(0,2.8,0,5.5,3.0,4.2,'#ffdf5c');b(0,2.8,0,4.2,3.0,5.5,'#ffd236')
    b(0,.4,0,3.6,1.3,3.6,'#e09112')
    for(const s of [-1,1])b(s*1.3,4.6,0,2.1,1.0,4.0,'#ffe87a')
    b(-1.35,3.3,2.65,1.2,1.5,.35,'#fff8c4');b(2.65,3.3,-1.0,.35,1.4,1.2,'#fff8c4')
    b(0,5.4,0,.85,2.2,.85,'#5e3420');b(.45,6.4,0,.85,.85,.85,'#5e3420')
    b(1.85,5.9,.2,2.3,1.05,1.5,'#4ee063');b(2.7,6.3,.2,1.3,.85,1.1,'#2ea348')
    return finish()
  }
  return null
}
export function arrowModel(){
  // World-space flying arrow (~0.88 blocks long), arrowhead pointing toward +Z
  const {box:b,finish}=cubeBatch()
  b(0,0,0,.055,.055,.66,'#b8763e')
  b(0,0,.36,.12,.12,.14,'#4edaff');b(0,0,.44,.075,.075,.10,'#f2ffff')
  b(0,0,-.29,.20,.03,.17,'#ff5e78');b(0,0,-.29,.03,.20,.17,'#fff5d6')
  b(0,0,-.37,.14,.03,.08,'#fff5d6');b(0,0,-.37,.03,.14,.08,'#ff5e78')
  const mesh=finish()
  mesh.castShadow=false
  return mesh
}
export function renderIsland(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.setSize(2200,1400,false);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-11,11,7,-7,.1,95)
  cam.position.set(0,10.5,29);cam.lookAt(0,0,0)
  const sky=new T.HemisphereLight(0xfff9ed,0xebccff,1.83),sun=new T.DirectionalLight(0xffedca,2.33)
  sun.position.set(-8,18,10);sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:.1,far:62})
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.023
  scene.add(sky,sun)
  scene.fog=new T.FogExp2(0xa9eaff,.013)
  const rand=rng(749),pick=a=>a[Math.floor(rand()*a.length)]
  function island(x,y,z,r,turn,kind) {
    const {box:b,finish}=cubeBatch()
    const g=new T.Group();scene.add(g);g.position.set(x,y,z);g.rotation.y=turn
    const grass=['#80cf35','#97da39','#abdf48','#90d542','#80c642'],dirt=['#a0633d','#8c4e36','#854839','#9f5a38'],rock=['#515269','#585474','#3f425e','#696b81']
    function tree(x,y,z,h,pink=false){
      const col=pink?['#ff7c9e','#f45285','#ffacc2','#fe86ab']:['#208349','#389b32','#5db930','#79c532']
      b(x,y+h/2,z,.58,h,.58,'#6c3b2c')
      b(x+.35,y+h*.68,z,.98,.38,.47,'#79412b')
      for(let k=0;k<3;k++){
        const l=k===2?1:2
        for(let i=-l;i<=l;i++)for(let j=-l;j<=l;j++){
          if(Math.abs(i)+Math.abs(j)>l+1&&rand()<.85)continue
          b(x+i*.65,y+h-.32+k*.66,z+j*.65,.67,.72,.67,pick(col))
        }
      }
    }
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const radius=Math.hypot(i,j)
      if(radius>r+.35+rand()*.65)continue
      const low=kind===1&&(j>=3||i<=-3)&&radius>3.6?1:0
      const edge=radius>r-.7
      const d=2+Math.floor((r-radius)*.65+rand()*2.2)
      for(let k=0;k<d;k++){
        const u=-k-.5-low
        b(i,u,j,1.002,1.002,1.002,pick(k<2?dirt:rock))
        if(k===0){
          b(i,u+.373,j,1.015,.268,1.015,pick(grass))
          for(let t=0;t<5;t++)b(i+rand()*.84-.42,u+.513,j+rand()*.84-.42,.16,.012,.15,pick(grass))
          if(edge||low||j>=1||i<0){
            for(let t=0;t<4;t++){
              b(i+rand()*.8-.4,u+.18+rand()*.16,j+.507,.17,.16,.03,pick(grass))
              b(i-.507,u+.18+rand()*.16,j+rand()*.8-.4,.03,.16,.17,pick(grass))
            }
          }
          if((radius>2||kind!==1)&&rand()<.33){
            for(let t=-1;t<=1;t++)b(i+t*.12,-low+.13,j,.09,.16+rand()*.36,.09,'#47982c')
            if(rand()<.62){
              b(i,-low+.32,j,.06,.6,.06,'#309439')
              b(i,-low+.61,j,.32,.23,.28,pick(['#fff5e6','#ff5644','#ffb817']))
              b(i,-low+.64,j+.14,.12,.11,.05,'#ffd449')
            }
          }
        }
        if(edge||j>=2)for(let l=0;l<4;l++){
          b(i+rand()*.8-.4,u+rand()*.62-.38,j+.51,.18,.15,.025,pick(k<2?dirt:rock))
          b(i-.51,u+rand()*.62-.38,j+rand()*.8-.4,.02,.16,.18,pick(k<2?dirt:rock))
        }
      }
    }
    if(kind===1){
      tree(3.3,0,-1.7,3.8);tree(4.9,0,.25,3)
      for(let i=0;i<4;i++)b(2.6+i*.5,.35,-2.5,.5,.7,.6,pick(rock))
    }else if(kind===2){
      tree(-1,0,0,2.05,true)
      b(1.1,1.68,-.7,.14,3.4,.14,'#543840');b(1.8,2.86,-.7,1.35,.89,.17,'#ff4358')
      b(2.65,2.56,-.7,.48,.7,.16,'#df324b')
      b(1,-4,2.1,.85,8,.8,'#4bd7fd');b(1.28,-4,2.54,.12,8,.04,'#a5f8fe')
    }else tree(0,0,0,1.8)
    g.add(finish())
  }
  island(5.2,-1.9,3,5,.53,1)
  island(1.1,-1.1,-9,2,-.58,2)
  island(-9,-2,-5,4,.35,0)
  island(10,-2.6,-10,3,.4,0)
  island(-2,-5,-6,2,.4,0)
  const player=new T.Group(),model=fox(),sword=blade()
  player.add(model,sword);sword.rotation.z=.69;sword.position.set(-5.8,6.7,3.6)
  player.position.set(5,-1.88,3.15);player.scale.setScalar(.296);player.rotation.y=-.5
  scene.add(player)
  const clouds=cubeBatch()
  for(const [x,y,z,w] of [[-8,-2,-19,4],[7,-2,-17,4],[-1,-2,-20,2],[1,-6,-24,3],[-10,-7,-20,5],[8,-8,-22,3],[-3,-10,-17,4],[11,-3,-11,4]]){
    for(let i=-2;i<=2;i++){
      const h=.4+(2-Math.abs(i))*rand()*.82
      clouds.box(x+i*w*.36,y+h*.5,z,w*.51,h,1.5+rand(),0xffffff)
    }
  }
  const c=clouds.finish();c.castShadow=false;scene.add(c)
  renderer.render(scene,cam)
  renderer.dispose()
}
