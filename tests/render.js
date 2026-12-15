import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage()
  page.on('console',m=>console.log(m.text()))
  await page.goto('http://localhost:4173/rules.js')
  const png=await page.evaluate(async()=>{
    const {renderIsland}=await import('/art.js')
    const canvas=document.createElement('canvas')
    renderIsland(canvas)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await writeFile('public/island.png',Buffer.from(png,'base64'))
}finally{await browser.close()}
