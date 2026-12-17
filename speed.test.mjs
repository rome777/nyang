import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright-core'
import {makeServer} from './server.mjs'
import assert from 'node:assert/strict'
const port=18892,base='http://127.0.0.1:'+port
const local=makeServer(port).listen(port,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const version of ["ac7d971","current"]){
 const page=await browser.newPage({viewport:{width:900,height:480}})
 await page.addInitScript(()=>{
   window.EventSource=class {
    constructor(){window.feed=this;this.readyState=1}
    close(){}
   }
   navigator.mediaDevices.getUserMedia=async()=>{
    const c=document.createElement('canvas'); c.width=1920;c.height=1080
    const ctx=c.getContext('2d')
    setInterval(()=>{
     ctx.fillStyle='white';ctx.fillRect(0,0,1920,1080)
     ctx.font='55px sans-serif';ctx.fillStyle='black'
     for(let i=0;i<5;i++)ctx.fillText('QUESTION '+window.q+'   Test 1234',540,245+i*140)
    },32)
    return c.captureStream(30)
   }
 })
 const times=[]
 let n=0,clock=0,photo=0,solved=0
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname
   const json=v=>route.fulfill({json:v})
   if(version!=='current'&&['/client.js','/engine.js'].includes(path))return route.fulfill({contentType:'text/javascript',body:execFileSync('git',['show',version+':'+path.slice(1)])})
   if(path==='/health')return json({ready:true})
   if(path==='/seat')return json({token:'TEST0010'})
   if(path==='/official-status')return json({phase:'idle',mode:'practice',round:'0',seats:[]})
   if(path==='/solve'){
    photo=performance.now()
    await new Promise(done=>setTimeout(done,200))
    solved=performance.now()
    return json({key:String(n),number:n,remaining:60,choice:2})
   }
   if(path==='/answer'){
    const end=performance.now()
    times.push([Math.round(photo-clock),Math.round(end-solved),Math.round(end-clock)])
    return json({ok:true,mode:'contest',question_no:n,choice:2,elapsed:0})
   }
   if(['/','/client.js','/engine.js'].includes(path))return route.continue()
   return route.abort()
 })
 page.on('pageerror',e=>console.log(e.message)); await page.goto(base+'/#contest')
 await page.click('#start')
 await page.waitForFunction(()=>window.feed&&document.querySelector('video').readyState>=2&&document.querySelector('#state').textContent==='문제 시작 대기')
 for(n=1;n<=10;n++){
  clock=performance.now()
  await page.evaluate(i=>{window.q=i;window.feed.onmessage({data:JSON.stringify({phase:'live',no:i,round:'T'+i,mode:'practice',left:60000,seats:[]})})},n)
  await page.waitForFunction(i=>document.querySelector('#state').textContent.startsWith(i+'번 · '),n,{timeout:4500}).catch(async e=>{console.log(n,times,await page.innerText('#state'));throw e})
 }
 assert.equal(times.length,10)
 console.log('capture,confirmation,total ms',times)
 console.log(version,'median',times[0].map((_,i)=>times.map(t=>t[i]).sort((a,b)=>a-b).slice(4,6).reduce((a,b)=>(a+b)/2)))
 await page.close()
 }
}finally{await browser.close();local.close()}


