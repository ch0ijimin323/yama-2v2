import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {openPlayer,leave,handle,rooms,update} from './arena.js'
const types={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2'}
const server=createServer(async(req,res)=>{
  const url=req.url.split('?')[0]
  const path=url==='/'?'index.html':url.slice(1)
  const ext=path.split('.').at(-1)
  if(!/^[\w.-]+$/.test(path)||!Object.hasOwn(types,ext))return res.writeHead(404).end()
  const base=['three.module.js','three.core.js'].includes(path)?'node_modules/three/build/':'public/'
  try{
    const data=await readFile(new URL(base+path,import.meta.url))
    res.writeHead(200,{'Content-Type':types[ext]+'; charset=utf-8','Cache-Control':'no-cache'});res.end(data)
  }catch{res.writeHead(404).end()}
})
// Allow the serving host and an explicitly configured frontend origin.
const frontendOrigin=process.env.YAMA_FRONTEND_ORIGIN
const sameOrigin=(origin,host)=>{try{return new URL(origin).host===host}catch{return false}}
const wss=new WebSocketServer({server,maxPayload:4096,verifyClient:({origin,req})=>!origin||sameOrigin(origin,req.headers.host)||origin===frontendOrigin})
wss.on('connection',socket=>{
  const p=openPlayer(socket)
  socket.alive=true;socket.on('pong',()=>socket.alive=true)
  socket.on('error',()=>socket.terminate())
  socket.on('close',()=>leave(p))
  // At most 120 messages a second per socket (input is sent about 30 times a second); the rest are dropped.
  let budget=120,refill=Date.now()
  socket.on('message',buf=>{
    const t=Date.now();budget=Math.min(120,budget+(t-refill)*.12);refill=t
    if(--budget<0)return
    let msg
    try{msg=JSON.parse(buf.toString())}catch{return}
    try{handle(p,msg)}catch(e){console.error('handle failed',e)}
  })
})
setInterval(()=>{for(const s of wss.clients){if(!s.alive)s.terminate();else{s.alive=false;s.ping()}}},15000)
// Fixed 20 Hz simulation (one tick every 50 ms) driven by elapsed time, so late timers catch up instead of slowing the game.
const STEP=50
let frame=0,last=Date.now(),owed=0
setInterval(()=>{
  const now=Date.now()
  owed=Math.max(0,Math.min(owed+now-last,STEP*4));last=now
  while(owed>=STEP){owed-=STEP;frame++;for(const r of rooms.values()){try{update(r,now,true)}catch(e){console.error('update failed',e)}}}
},8)
server.listen(Number(process.env.PORT||4173),process.env.HOST||'0.0.0.0',()=>console.log('야마 http://localhost:'+server.address().port))
