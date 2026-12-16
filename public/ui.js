import {GOAL} from './rules.js'
import {renderHud, triggerRegen} from './hud.js'
const $=id=>document.getElementById(id)
const paths={
 user:'M7 2h10v10H7z M3 22v-5h3v-2h12v2h3v5',
 plus:'M12 3v18M3 12h18',
 dice:'M3 3h18v18H3zM8 8h.5M16 8h.5M12 12h.5M8 16h.5M16 16h.5',
 door:'M11 4h10v16H11M2 12h13M9 6l6 6-6 6',
 book:'M2 4h7l3 2 3-2h7v15h-7l-3 2-3-2H2zM12 6v15',
 full:'M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6',
 sound:'M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8M19 4q7 8 0 16',
 mute:'M3 9h4l6-5v16l-6-5H3zM16 9l6 6M22 9l-6 6',
 target:'M12 3a9 9 0 1 0 .01 0M12 1v5M12 18v5M1 12h5M18 12h5M11 12h2',
 copy:'M8 8h13v13H8zM3 16V3h13'
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
for(let n=0;n<30;n++){
 const e=document.createElement('i'),s=3+Math.random()*5
 e.style.cssText='width:'+s+'px;height:'+s+'px;left:'+Math.random()*98+'%;top:'+Math.random()*99+'%;animation-delay:-'+Math.random()*8+'s'
 $('motes').append(e)
}
const randName=()=>['날쌘','용감한','졸린','반짝이는','배고픈','느긋한'][Math.floor(Math.random()*6)]+['여우','두더지','수달','토끼','펭귄','다람쥐'][Math.floor(Math.random()*6)]+Math.floor(10+Math.random()*90)
$('name').value=localStorage.yamaName||randName()
const escape=s=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let sound=localStorage.yamaSound!=='off',audio
const soundBtn=document.querySelector('[data-do=sound]')
const soundAction=()=>sound?'소리 끄기':'소리 켜기'
function setSound(){
 soundBtn.innerHTML=icon(sound?'sound':'mute');soundBtn.ariaLabel=soundAction()
 const menuSound=$('modal').querySelector('[data-do=sound]')
 if(menuSound)menuSound.textContent=soundAction()
}
setSound()
function beep(freq=530,duration=.08,type='sine'){
 if(!sound||!window.AudioContext)return
 audio??=new AudioContext()
 if(audio.state==='suspended')audio.resume()
 const osc=audio.createOscillator(),g=audio.createGain()
 osc.type=type;osc.frequency.value=freq;g.gain.value=.045;g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration)
 osc.connect(g).connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration)
}
let toastTimer
function toast(text){
 $('toastText').textContent=text;$('toast').hidden=false
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3100)
}
function modal(html, cls=''){
 const el=$('modal')
 el.className=cls||'card'
 el.innerHTML=html
 if(!el.open)el.showModal()
}
const button=(action,text,style='yellow')=>'<button class="cta '+style+'" data-do="'+action+'">'+text+'</button>'
function help(){
 modal('<h2>플레이 방법</h2><p>1대1 또는 2대2 방을 만들고 코드를 친구와 공유하세요. 모두 준비하면 방장이 경기를 시작할 수 있어요. 랜덤 매칭은 인원이 모이면 자동으로 시작해요. 상대 팀을 쓰러뜨릴 때마다 1점, 먼저 10점을 얻으면 승리!</p>'+
 [['이동 · 점프','WASD · Space'],['달리기 · 웅크리기','W 두 번 또는 Ctrl · Shift'],['아이템 선택','1–9 · 휠'],['공격 · 블록 채굴','왼쪽 클릭 · 길게 누르기'],['칼 방어 · 설치 · 활 · 황금 사과','오른쪽 클릭 (유지)'],['전설 검 줍기 · 교체','F'],['점수판 · 메뉴','Tab · Esc']].map(([a,b])=>'<div class="row">'+a+'<b>'+b+'</b></div>').join('')+
 '<p>좌클릭으로 클릭할 때마다 공격하고, 길게 눌러 블록을 부수세요. 검을 들고 오른쪽 클릭을 유지하면 칼 방어로 정면 피해를 줄이며, 블록 설치·활 당기기·황금 사과 먹기도 오른쪽 클릭으로 사용해요. 양 팀 시작 지점 근처에서는 블록 설치와 채굴이 막혀 있어요. 부활하면 3초간 보호되고, 쓰러진 자리에 전설 검만 남아요.</p><p>허기와 경험치 표시는 장식이며 전투에 영향을 주지 않아요.</p>'+button('close','확인'))
}
let socket,id,room,scene,match,current,me,phase='home',slot=0,loading=false,playing=false,resumeHint=false,lockReq=0,keys={},atk=0,uses=0,ctrlDown=false,wDoubleSprint=false,lastWDown=0
const clearInput=()=>{keys={};ctrlDown=false;wDoubleSprint=false}
const coarse=matchMedia('(pointer:coarse)').matches
const playerOf=k=>match?.players.find(p=>p.id===k)
const nameOf=k=>playerOf(k)?.name||'?'
function send(type,data={}){
 if(socket?.readyState===1)socket.send(JSON.stringify({type,...data}))
 else toast('서버에 다시 연결하는 중이에요.')
}
function connect(){
 socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host)
 socket.onopen=()=>{$('online').textContent='서버 연결됨';$('online').className='live'}
 socket.onmessage=e=>receive(JSON.parse(e.data))
 socket.onclose=()=>{
   $('online').textContent='다시 연결 중';$('online').className=''
   if(phase!=='home'){reset();toast('연결이 끊겼어요. 방에 다시 입장해 주세요.')}
   setTimeout(connect,1800)
 }
}
connect()
function clearGame(){
 playing=false;resumeHint=false;lockReq++;clearInput();atk=0;uses=0;me=null;current=null;match=null
 clearTimeout(hitTimer);$('aim').classList.remove('hit','crit')
 document.exitPointerLock?.();$('modal').close();scene?.stop()
 $('home').hidden=false;$('game').hidden=true;$('board').hidden=true;$('death').hidden=true
 $('killFeed').replaceChildren();$('feedback').textContent=''
}
function reset(){
 phase='home';clearGame();room=null;$('menu').hidden=false;$('room').hidden=true
 $('join').hidden=true;$('start').hidden=false
}
function lobby(r){
 phase='lobby';clearGame();room=r;$('menu').hidden=true;$('room').hidden=false
 const teamSize=r.teamSize??2,capacity=2*teamSize
 if(r.matchmaking){
   $('room').innerHTML='<div class="matchmaking-status"><h3 role="status">'+teamSize+'대'+teamSize+' 랜덤 매칭 · '+r.players.length+' / '+capacity+'</h3>'+
     button('leave','매칭 취소','white')+'</div>'
   return
 }
 const mine=r.players.find(p=>p.id===id),all=r.players.length===capacity&&r.players.every(p=>p.ready)
 const teams=[0,1].map(j=>{
   const group=r.players.filter(p=>p.team===j)
   return '<section class="team"><strong class="'+(j?'red':'blue')+'">'+(j?'레드':'블루')+' 팀</strong>'+Array.from({length:teamSize},(_,i)=>{
     const p=group[i]
     return p?'<div>'+escape(p.name)+(p.id===id?' (나)':'')+'<small class="'+(p.ready?'ready':'')+'">'+(p.id===r.host?'방장 · ':'')+(p.ready?'준비 완료':'대기 중')+'</small></div>':'<div>＋<small>입장 대기</small></div>'
   }).join('')+'</section>'
 }).join('')
 $('room').innerHTML='<h3>'+teamSize+'대'+teamSize+' · '+r.players.length+' / '+capacity+'</h3><button class="code" data-do="copy">'+r.code+icon('copy')+'</button><div class="teams">'+teams+'</div>'+
 '<div class="row"><button data-do="team">팀 변경 ⇄</button><button data-do="leave">방 나가기</button></div>'+
 button('ready',mine.ready?'준비 취소':'준비하기',mine.ready?'white':'yellow')+
 (r.host===id?'<button data-do="begin" class="cta yellow" '+(all?'':'disabled')+'>경기 시작</button>':'<p>방장이 시작할 때까지 기다려 주세요.</p>')
 if(r.notice)toast(r.notice)
}
function receive(m){
 switch(m.type){
 case 'self':id=m.id;break
 case 'error':toast(m.text);break
 case 'lobby':lobby(m);break
 case 'matchmaking-ended':reset();toast('상대가 나가서 경기가 종료됐어요.');break
 case 'begin':{
   phase='match';match=m;room=null;$('home').hidden=true;$('game').hidden=false
   $('modal').close();playing=false;resumeHint=false;lockReq++;slot=0;atk=0;uses=0;clearInput();me=null;current=null
   scene.begin(m,id);beep(825,.3);break
 }
 case 'state':{
   if(!match)break
   current=m
   const p=m.players.find(p=>p.id===id)
   if(!p)break
   if(!me||me.serial!==p.serial){slot=Number.isInteger(p.selected)?p.selected:0;scene.look(p.yaw,p.pitch);atk=0;uses=0;clearInput();beep(780,.18)}
   me=p;scene.state(m,p)
   hud();break
 }
 case 'pickup':select(m.slot);keys.hold=false;keys.use=false;feedback('전설 검 획득');break
 case 'block':scene?.block(m);beep(110,.13,'triangle');break
 case 'crack':scene?.crack?.(m);break
 case 'strike':scene?.strike(m);if(m.id===id)beep(m.orb?385:165,.12,'triangle');break
 case 'kill':{
   const kf=$('killFeed')
   const victim=playerOf(m.to), killer=playerOf(m.from)
   const vCls=victim?.team?'t-red':'t-blue', kCls=killer?.team?'t-red':'t-blue'
   const div=document.createElement('div')
   div.innerHTML='<span class="'+vCls+'">'+escape(nameOf(m.to))+'</span> 님이 <span class="'+kCls+'">'+escape(nameOf(m.from))+'</span> 님에게 쓰러졌습니다'
   kf.append(div)
   while(kf.children.length>5)kf.firstChild.remove()
   setTimeout(()=>div.classList.add('fade'),9300)
   setTimeout(()=>div.remove(),10000)
   break
 }
 case 'hurt':$('damage').style.opacity=.85;setTimeout(()=>$('damage').style.opacity=0,200);scene?.hurt?.(m.dir,m.value);beep(85,.19);break
 case 'heal':triggerRegen(5000);beep(980,.24);break
 case 'protected':feedback('보호 중');break
 case 'denied':feedback('시작 지점 근처에서는 블록을 쓸 수 없어요',1600);break
 case 'hit':feedback((m.crit?'★ 치명 ':'✦ ')+m.value);hitMark(m.crit);scene?.hit?.(m.crit);beep(m.crit?1320:1040,m.crit?.13:.09);break
 case 'end':{
   phase='end';playing=false;document.exitPointerLock?.();clearInput()
   const win=match.players.find(p=>p.id===id).team===m.winner
   modal('<h2>'+(win?'승리!':'패배')+'</h2>'+scores()+button('again',match.matchmaking?'다시 랜덤 매칭':'대기실로 돌아가기')+button('leave','나가기','white'))
   beep(win?960:160,.5);break
 }
 }
}
let fb,hitTimer
function feedback(t,ms=400){$('feedback').textContent=t;clearTimeout(fb);fb=setTimeout(()=>$('feedback').textContent='',ms)}
function hitMark(crit=false){
 const a=$('aim')
 a.classList.remove('hit','crit')
 a.classList.add('hit')
 if(crit)a.classList.add('crit')
 clearTimeout(hitTimer)
 hitTimer=setTimeout(()=>a.classList.remove('hit','crit'),170)
}
const matchTitle=()=>match.practice?'야마 연습장':'야마 '+(match.teamSize??2)+'대'+(match.teamSize??2)
function scores(){
 const players=current.players.map(p=>({p,info:match.players.find(q=>q.id===p.id)}))
 players.sort((a,b)=>(a.info?.team??0)-(b.info?.team??0))
 return '<h3>'+matchTitle()+' · 블루 '+current.score[0]+' : '+current.score[1]+' 레드</h3>'+players.map(({p,info})=>{
 const tCls=info?.team?'t-red':'t-blue'
 const hpText=p.dead?'<span class="tab-dead">사망</span>':'<span class="tab-hp">♥ '+p.hp+'/'+(p.maxHp||20)+'</span>'
 return '<div class="row"><span class="tab-name"><i class="tab-dot '+tCls+'"></i><span class="'+tCls+'">'+escape(info?.name||'?')+'</span></span><span class="tab-stat"><b>'+p.kills+' 처치 · '+p.deaths+' 사망</b>'+hpText+'</span></div>'
 }).join('')
}
function hud(){
 const m=current,p=me
 if(!m||!p)return
 const score=m.score.join(':')+matchTitle()
 if($('score').dataset.key!==score){
  $('score').dataset.key=score
  $('score').innerHTML='<div class="sb-title">'+matchTitle()+'</div>'+
   '<div class="sb-row"><span class="sb-name t-blue">블루 팀</span><b class="sb-val">'+m.score[0]+'</b></div>'+
   '<div class="sb-row"><span class="sb-name t-red">레드 팀</span><b class="sb-val">'+m.score[1]+'</b></div>'+
   '<div class="sb-goal">'+(match.practice?'연습장':'목표 '+GOAL+'점')+'</div>'
 }
 $('death').hidden=!p.dead
 if(p.dead)$('deathTimer').textContent='부활까지 '+(p.dead/1000).toFixed(1)+'초'
 $('notice').textContent=p.dead||$('modal').open?'':m.wait?Math.ceil(m.wait/1000):!playing?(resumeHint?'화면을 클릭해 계속':coarse?'화면을 터치해 시작':'화면 클릭으로 시작'):''
 const near=(m.drops||[]).some(d=>Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z)<2.3)
 $('protection').textContent=p.dead?'':near?'전설 검 · '+(coarse?'줍기':'F 키로 교체'):p.shield&&!m.wait?'◆ 부활 보호 '+(p.shield/1000).toFixed(1)+'초':''
 if(!$('board').hidden)$('board').innerHTML=scores()
 renderHud({me:p,state:m,slot,practice:match.practice})
}
async function prepare(){
 if(scene)return true
 if(loading)return false
 loading=true
 try{
   const {makeScene}=await import('./scene.js')
   scene=makeScene($('view'));return true
 }catch(e){console.error(e);toast('3D 화면을 열 수 없어요. WebGL을 지원하는 브라우저로 접속해 주세요.');return false}
 finally{loading=false}
}
function pause(){
 if(phase!=='match')return
 playing=false;resumeHint=false;lockReq++;clearInput();document.exitPointerLock?.()
 modal('<h2>게임 메뉴</h2><div class="mc-menu-btns"><button class="mc-btn" data-do="resume">게임으로 돌아가기</button><button class="mc-btn" data-do="help">플레이 방법</button><button class="mc-btn" data-do="sound">'+soundAction()+'</button><button class="mc-btn" data-do="leave">방 나가기</button></div>','mc-pause')
 if(me&&current)hud()
}
function play(resuming=false){
 if(phase!=='match')return
 $('modal').close();playing=true;resumeHint=false
 if(me&&current)hud()
 if(!coarse){
  const req=++lockReq
  const fail=()=>{
   if(req!==lockReq||phase!=='match'||$('modal').open||document.pointerLockElement===$('view'))return
   lockReq++
   if(resuming){playing=false;resumeHint=true;if(me&&current)hud()}
   else toast('마우스를 움직여 시점을 돌릴 수 있어요.')
  }
  document.addEventListener('pointerlockerror',fail,{once:true})
  try{
   const p=$('view').requestPointerLock?.()
   if(p?.then)p.then(()=>document.removeEventListener('pointerlockerror',fail),fail)
  }catch{fail()}
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.slot){select(+b.dataset.slot);return}
 const a=b.dataset.do
 if(a!=='sound')beep()
 switch(a){
 case 'sound':sound=!sound;localStorage.yamaSound=sound?'on':'off';setSound();beep();break
 case 'full':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없어요.')}break
 case 'help':help();break
 case 'close':$('modal').close();if(phase==='match')pause();break
 case 'dice':$('name').value=randName();break
 case 'join':$('start').hidden=true;$('join').hidden=false;$('code').value='';$('code').focus();break
 case 'back':reset();break
 case 'create':case 'matchmake':case 'practice':case 'enter':{
   const name=$('name').value.trim(),code=$('code').value.trim()
   if(!name){reset();$('name').focus();toast('닉네임을 입력해 주세요.');break}
   if(a==='enter'&&!/^\d{6}$/.test(code)){toast('6자리 숫자를 입력해 주세요.');break}
   if(!await prepare())break
   localStorage.yamaName=name
   send(a==='enter'?'join':a,{name,code,teamSize:Number($('teamSize').value)});break
 }
 case 'leave':send('leave');reset();break
 case 'copy':try{await navigator.clipboard.writeText(room.code);toast('방 코드를 복사했어요.')}catch{prompt('방 코드를 복사하세요.',room.code)}break
 case 'ready':case 'team':case 'again':send(a);break
 case 'begin':send('start');break
 case 'resume':play(true);break
 case 'pause':pause();break
 }
})
$('modal').oncancel=e=>{if(phase==='end')e.preventDefault();else if(phase==='match'){e.preventDefault();play(true)}}
$('code').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'')
$('code').onkeydown=e=>{if(e.key==='Enter')document.querySelector('[data-do=enter]').click()}
$('name').onkeydown=e=>{if(e.key==='Enter')document.querySelector('[data-do=create]').click()}
const codes={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',ShiftLeft:'crouch',ShiftRight:'crouch',Space:'jump'}
const select=i=>{slot=((i%9)+9)%9;if(me){hud();scene?.select(slot);beep(420,.05)}}
const take=()=>{if(me&&playing&&!me.dead)send('action',{mode:'take',...scene.direction(),slot,serial:me.serial})}
window.onkeydown=e=>{
 if(phase!=='match'||$('modal').open)return
 if(e.code==='Tab'){e.preventDefault();$('board').hidden=false;return}
 if(e.code==='Escape'){e.preventDefault();pause();return}
 if(!playing)return
 if(!coarse&&document.pointerLockElement!==view)try{view.requestPointerLock?.()?.catch?.(()=>{})}catch{}
 if(e.code==='ControlLeft'||e.code==='ControlRight'){ctrlDown=true;e.preventDefault();return}
 if(e.code==='KeyW'&&!e.repeat){
  const now=performance.now()
  if(now-lastWDown<=300)wDoubleSprint=true
  lastWDown=now
 }
 if(codes[e.code]){
  keys[codes[e.code]]=true
  if(e.code==='KeyS'||codes[e.code]==='crouch')wDoubleSprint=false
  e.preventDefault()
 }
 if(e.code==='KeyF'&&!e.repeat)take()
 if(/^Digit[1-9]$/.test(e.code))select(+e.code.at(-1)-1)
}
window.onkeyup=e=>{
 if(e.code==='ControlLeft'||e.code==='ControlRight')ctrlDown=false
 if(codes[e.code]){keys[codes[e.code]]=false;if(e.code==='KeyW')wDoubleSprint=false}
 if(e.code==='Tab')$('board').hidden=true
}
window.onblur=()=>{clearInput();$('board').hidden=true}
const view=$('view')
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&playing)pause()})
view.oncontextmenu=e=>e.preventDefault()
view.onwheel=e=>{if(playing&&e.deltaY)select((slot+(e.deltaY>0?1:8))%9)}
let touch
view.onpointerdown=e=>{
 if(!playing){play();return}
 if(e.pointerType==='touch'){touch=[e.clientX,e.clientY];view.setPointerCapture(e.pointerId);return}
 if(e.button===0){keys.hold=true;atk++;sendInput()}
 else if(e.button===2){keys.use=true;uses++;sendInput()}
}
document.onpointermove=e=>{
 if(!playing)return
 if(touch&&e.pointerType==='touch'&&e.target===view){scene.turn((e.clientX-touch[0])*2,(e.clientY-touch[1])*2);touch=[e.clientX,e.clientY]}
 // The view follows the mouse without any click, locked or not (some browsers refuse the lock).
 else if(e.pointerType==='mouse'){scene.turn(e.movementX,e.movementY);cursor=[e.clientX,e.clientY]}
}
// Without the mouse lock the pointer would wander over the screen. Hide it so only the crosshair shows, and keep turning
// while it rests at a screen edge, so the view never stops because the pointer ran out of room.
let cursor=null
setInterval(()=>{
 const free=playing&&!coarse&&document.pointerLockElement!==view
 view.style.cursor=free?'none':''
 if(!free||!cursor)return
 const edge=.06,w=innerWidth,h=innerHeight,[x,y]=cursor
 const dx=x<w*edge?-1:x>w*(1-edge)?1:0,dy=y<h*edge?-1:y>h*(1-edge)?1:0
 if(dx||dy)scene.turn(dx*6,dy*6)
},16)
document.onpointerup=e=>{
 if(e.pointerType==='mouse'){
  if(e.button===0)keys.hold=false
  if(e.button===2)keys.use=false
  if(!e.buttons){keys.hold=false;keys.use=false}
 }
 if(e.target===view)touch=null
}
document.querySelectorAll('[data-touch]').forEach(b=>{
 const a=b.dataset.touch
 b.onpointerdown=e=>{
  b.setPointerCapture(e.pointerId)
  if(!playing)play()
  if(a==='jump')keys.jump=true
  else if(a==='hit'){keys.hold=true;atk++;sendInput()}
  else if(a==='use'){keys.use=true;uses++;sendInput()}
  else if(a==='take')take()
 }
 b.onpointerup=b.onpointercancel=()=>{
  if(a==='jump')keys.jump=false
  else if(a==='hit')keys.hold=false
  else if(a==='use')keys.use=false
 }
})
const pad=$('pad')
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
pad.onpointermove=e=>{
 if(!pad.hasPointerCapture(e.pointerId))return
 const r=pad.getBoundingClientRect(),x=e.clientX-r.left-55,y=e.clientY-r.top-55
 Object.assign(keys,{w:y< -14,s:y>14,a:x< -14,d:x>14,padSprint:y< -40})
 pad.firstChild.style.transform='translate('+Math.max(-36,Math.min(36,x))+'px,'+Math.max(-36,Math.min(36,y))+'px)'
}
pad.onpointerup=pad.onpointercancel=()=>{Object.assign(keys,{w:false,a:false,s:false,d:false,padSprint:false});pad.firstChild.style.transform=''}
function inputKeys(){
 if(!playing)return {w:false,a:false,s:false,d:false,jump:false,sprint:false,crouch:false,hold:false,use:false}
 const w=!!keys.w,s=!!keys.s,crouch=!!keys.crouch
 if(!w||s||crouch)wDoubleSprint=false
 const sprint=!crouch&&(ctrlDown||(wDoubleSprint&&w&&!s)||!!keys.padSprint)
 return {w,a:!!keys.a,s,d:!!keys.d,jump:!!keys.jump,sprint,crouch,hold:!!keys.hold,use:!!keys.use}
}
function sendInput(){
 if(phase==='match'&&me&&!me.dead)send('input',{...scene.direction(),slot,serial:me.serial,keys:inputKeys(),atk,uses})
}
setInterval(sendInput,1000/30)
