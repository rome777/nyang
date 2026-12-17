import {chromium} from 'playwright-core'
import {makeServer} from './server.mjs'
import assert from 'node:assert/strict'
const port=18891,base='http://127.0.0.1:'+port
const server=makeServer(port).listen(port,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const host=await browser.newPage({viewport:{width:1366,height:768}})
 const app=await browser.newPage({viewport:{width:844,height:390}})
 const failures=[]
 for(const page of [host,app])page.on('pageerror',e=>failures.push(String(e)))
 await host.goto(base+'/host')
 await host.click('#edit')
 await host.fill('textarea','1+1은?|1|2|3|4|2\n3×4는?|12|20|11|24|1')
 await host.click('#save')
 await app.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const c=document.createElement('canvas');c.width=1280;c.height=720
   const ctx=c.getContext('2d')
   setInterval(()=>{ctx.fillStyle='white';ctx.fillRect(0,0,1280,720);ctx.font='44px sans-serif';ctx.fillStyle='black';for(let i=0;i<5;i++)ctx.fillText('Test screen 1234',280,180+i*84)},75)
   return c.captureStream(12)
  }
 })
 let calls=0
 await app.route('**/health',r=>r.fulfill({json:{ready:true}}))
 await app.route('**/solve',async r=>{
  assert.ok(r.request().postDataJSON().image.startsWith('/9j/'))
  const jpg=Buffer.from(r.request().postDataJSON().image,'base64')
  const frame=jpg.indexOf(Buffer.from([255,192]))
  assert.ok(frame>0)
  assert.equal(jpg.readUInt16BE(frame+7)*3,jpg.readUInt16BE(frame+5)*4)
  calls++
  await r.fulfill({json:{key:'question'+calls,number:calls,remaining:10,choice:calls===1?2:1}})
 })
 await app.route(base+'/answer',r=>{failures.push('contest');return r.abort()})
 await app.route('**/seat',r=>r.fulfill({json:{token:'TEST0010'}}))
 await app.goto(base+'/?presence=10#practice')
 await host.waitForSelector('#seats .waiting')
 assert.match(await host.innerText('#seats .waiting'),/그루10.*접속 중/s)
 await app.selectOption('#target','contest')
 await host.waitForFunction(()=>document.querySelector('#count').textContent==='접속 0명')
 assert.equal(await app.inputValue('#target'),'contest')
 assert.equal(await app.getAttribute('#token','type'),'text')
 await app.selectOption('#target','practice')
 await app.click('#start')
 await host.waitForSelector('#seats .present')
 assert.match(await host.innerText('#seats .present'),/그루10.*인식 중/s)
 assert.equal(await host.inputValue('#seconds'),'10')
 await host.click('#action')
 await host.waitForFunction(()=>document.querySelector('#label').textContent.includes('종료'),null,{timeout:8000})
 await host.click('#stats')
 assert.match(await host.innerText('#summary'),/100%/)
 assert.equal(calls,2)
 assert.deepEqual(failures,[])
 console.log('Camera to practice server: two rounds passed')
}finally{await browser.close();server.close()}


