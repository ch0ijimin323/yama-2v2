import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1'}})
let browser
const errors=[]
const snap=(p,name)=>p.screenshot({path:join(tmpdir(),'yama-'+name+'.png')})
try{
 const [buf]=await once(server.stdout,'data',{signal:AbortSignal.timeout(5000)})
 const url=buf.toString().trim().split(' ').at(-1).replace('localhost','127.0.0.1')
 browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 const pages=await Promise.all([1,2,3,4].map(async n=>{
   const p=await browser.newPage({viewport:{width:1280,height:800}})
   p.setDefaultTimeout(15000)
   p.on('pageerror',e=>{errors.push(e.message);console.log(e)})
   p.on('console',m=>{if(m.type()==='error')console.log(m.text())})
   await p.goto(url);await p.waitForSelector('#online.live')
   await p.fill('#name','여우'+n)
   return p
 }))
 const [p,...others]=pages
 await snap(p,'desktop')
 await p.setViewportSize({width:390,height:844});await snap(p,'mobile')
 await p.setViewportSize({width:1280,height:800})
 await p.click('[data-do=practice]');await p.waitForSelector('#hotbar [data-slot="0"]')
 await p.waitForTimeout(700);await snap(p,'practice')
 await p.click('#view',{position:{x:390,y:370}})
 await p.keyboard.press('2')
 await p.waitForSelector('#hotbar [data-slot="1"].active')
 // Draw the bow for a full second per shot and keep shooting until the target is knocked out.
 for(let shot=0;shot<6&&await p.evaluate(()=>document.querySelector('#score b').textContent!=='1');shot++){
   await p.mouse.down({button:'right'});await p.waitForTimeout(1100)
   await p.mouse.up({button:'right'});await p.waitForTimeout(500)
 }
 await p.waitForFunction(()=>document.querySelector('#score b').textContent==='1',null,{timeout:3000})
 console.log('practice KO')
 await p.evaluate(()=>document.exitPointerLock?.())
 await p.waitForTimeout(250)
 if(!await p.isVisible('#modal'))await p.click('#pauseBtn')
 await p.click('#modal [data-do=leave]')
 await p.click('[data-do=create]')
 await p.waitForSelector('.code')
 const code=await p.textContent('.code')
 for(const client of others){
   await client.click('[data-do=join]');await client.fill('#code',code.trim())
   await client.click('[data-do=enter]');await client.waitForSelector('[data-do=ready]')
 }
 for(const client of pages)await client.click('[data-do=ready]')
 await p.waitForSelector('[data-do=begin]:enabled')
 await snap(p,'lobby')
 await p.click('[data-do=begin]')
 for(const client of pages)await client.waitForSelector('#hotbar [data-slot="0"]')
 await p.waitForTimeout(3300);await snap(p,'four')
 const guest=others[1]
 await guest.bringToFront()
 await guest.evaluate(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{
     writeText:async text=>{document.body.dataset.copiedRoomCode=text}
   }})
 })
 await guest.click('#pauseBtn')
 await guest.click('#modal [data-do=copy]')
 assert.equal(await guest.getAttribute('body','data-copied-room-code'),code.trim())
 await guest.click('#modal [data-do=leave]')
 await p.waitForSelector('#room:not([hidden])')
 assert.deepEqual(errors,[])
 console.log('4 browser sessions passed',tmpdir())
}finally{await browser?.close();server.kill()}
