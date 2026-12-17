import {createServer} from 'node:http'
import {writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {parse,sample} from './quiz.mjs'
import {compareModels} from './models.mjs'
import {solve} from './cloud/solver.mjs'

const dry=process.argv.includes('--dry')
if(!dry&&!process.env.OPENAI_API_KEY)throw Error('API 키 없음')
const bank=parse(sample),records=[],warm=[],images=[]
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const browser=await chromium.launch({channel:'chrome',headless:dry,args:['--kiosk','--start-fullscreen']})
const page=await browser.newPage({viewport:dry?{width:1280,height:800}:null})
await page.setContent(`<!DOCTYPE html><meta charset="utf-8">
<style>body{background:#080b10;color:white;margin:0;display:grid;place-items:center;height:100vh;font-family:'Malgun Gothic',sans-serif}
main{position:relative;background:#151b2c;width:min(112vh,92vw);aspect-ratio:4/3;border-radius:2vh;container-type:inline-size}
section{position:absolute;inset:8% 9%;font-size:3.45cqw;font-weight:bold}
p{margin:1.8cqw 0}h2{margin:2cqw 0;font-size:3.6cqw;min-height:11cqw}i{position:absolute;width:5%;aspect-ratio:1;background:cyan}
small{font-size:2cqw;color:#bec9ee}</style>
<main><i style="left:1%;top:1%"></i><i style="right:1%;top:1%"></i><i style="left:1%;bottom:1%"></i><i style="right:1%;bottom:1%"></i><section></section></main>`)
const display=(text)=>page.locator('section').evaluate((e,t)=>e.innerHTML=t,text)
const guide='<h2>냥이냥이 · 실기기 비교</h2>휴대폰을 세로로 고정하고<br>하늘색 네모 4개를 모두 담아 주세요.<p>정렬되면 자동으로 시작합니다.</p><small>로컬 연습 20문제 · 공식 제출 없음</small>'
await display(guide)
async function aligned(image){
 return page.evaluate(async src=>{
  const img=new Image();img.src='data:image/jpeg;base64,'+src;await img.decode()
  const c=document.createElement('canvas');c.width=320;c.height=240
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0,320,240)
  const p=ctx.getImageData(0,0,320,240).data
  const count=[0,0,0,0]
  for(let y=0;y<240;y++)for(let x=0;x<320;x++){
   if((x>90&&x<230)||(y>72&&y<168))continue
   const i=(x+y*320)*4
   if(p[i+1]>110&&p[i+2]>115&&Math.min(p[i+1],p[i+2])-p[i]>52)count[+(x>160)+2*(y>120)]++
  }
  return count
 },image)
}
const plan=bank.flatMap((_,i)=>[i%2===0,i%2!==0].map(old=>({n:i+1,old,id:String(i+1)+(old?'a':'b')})))
let size=112,task,seq=0,index=0,done=false,calibrating=true,good=0,started=0
async function advance(){
 if(index===plan.length){
  done=true
  await display('<h2>40장 촬영 완료</h2>휴대폰을 내려놓아도 됩니다.<p>AI 모델별로 채점 중입니다.</p>')
  await wait(1200)
  await browser.close()
  server.close()
  if(dry){console.log('dry complete',records.length);return}
  for(const [i,row] of records.entries()){
   const t=performance.now()
   try{
    if(!row.old){
     row.models=await compareModels(images[i],row.n,bank[row.n-1].answer)
     const base=row.models['gpt-4.1-mini']
     Object.assign(row,{ai:base.ms,correct:base.correct,read:base.read,retry:base.retry,error:!!base.error})
    }else{
    const r=await solve(images[i])
    row.ai=Math.round(performance.now()-t)
    row.read=r.number===row.n&&r.choice>0
    row.correct=row.read&&r.choice===bank[row.n-1].answer
    row.retry=!!r.retried
    }
   }catch{row.error=true;row.read=false;row.correct=false}
   images[i]=null
   console.log(row.n,row.method,row.ms,row.read,row.correct)
   writeFileSync('.expo/device104.json',JSON.stringify(records))
  }
  return
 }
 if(calibrating){
  task={id:'guide'+(++seq),old:seq%2===1}
  return
 }
 const q=plan[index],b=bank[q.n-1]
 await display('<small>문제 '+q.n+' / 20</small><h2>'+b.title+'</h2>'+b.options.map((o,i)=>'<p>'+'①②③④'[i]+' '+o+'</p>').join(''))
 await wait(400)
 task=q
}
const server=createServer(async(req,res)=>{
 const send=v=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(v))}
 try{
  if(req.headers.origin){res.writeHead(403);res.end();return}
  if(req.url==='/next')return send(done?{done}:task||{})
  if(req.url!=='/frame'||req.method!=='POST')return send({})
  let raw=''
  for await(const chunk of req){raw+=chunk;if(raw.length>4000000)throw Error('size')}
  const {id,image,method,ms}=JSON.parse(raw)
  if(!task||id!==task.id)return send({})
  const q=task
  task=null
  const counts=await aligned(image)
  const ok=counts.every(n=>n>=18&&n<1300)
  if(calibrating){
   const seen=counts.map(n=>n>=18&&n<1300)
   if(!dry){
    const some=seen.filter(Boolean).length
    if(some>0&&some<4&&seq%4===0&&size>84){
     size-=7
     await page.locator('main').evaluate((el,v)=>el.style.width='min('+v+'vh,92vw)',size)
    }
    const report=seen.map((s,i)=>['왼쪽 위','오른쪽 위','왼쪽 아래','오른쪽 아래'][i]+' '+(s?'✓':'×')).join('　')
    await display(guide+'<p style="color:#ffd591;font-size:2.4cqw">'+report+'</p>')
   }
   if(!started)started=Date.now()
   if(seq<=12||seq%10===0)console.log(seq,method,ms,counts)
   if(!dry&&seq>2&&warm.length<20){
    warm.push({method,ms,old:q.old})
    writeFileSync('.expo/warm104.json',JSON.stringify(warm))
   }
   good=ok?good+1:0
   if(good>=2&&seq>=4)calibrating=false
   else if(Date.now()-started>220000){send({});done=true;console.log('alignment timeout');await browser.close();server.close();return}
   else await wait(seq<13?380:950)
  }else if(!ok){
   console.log('alignment lost',index,counts)
   await display(guide);calibrating=true;good=0;started=Date.now()
   if(index%2){index--;records.pop();images.pop()}
  }else{
   records.push({n:q.n,old:q.old,ms,method})
   images.push(image);index++
   console.log('frame',index,method,ms)
  }
  send({})
  await advance()
 }catch(e){console.log(e.name);if(!res.headersSent)send({})}
})
server.listen(18792,'127.0.0.1')
await advance()
console.log('ready')
if(dry){
 const url='http://127.0.0.1:18792'
 for(let k=0;k<44;k++){
  while(!task&&!done)await wait(40)
  const q=await (await fetch(url+'/next')).json()
  const image=(await page.locator('main').screenshot({type:'jpeg'})).toString('base64')
  await fetch(url+'/frame',{method:'POST',body:JSON.stringify({id:q.id,image,ms:0,method:q.old?'legacy':'preview'})})
 }
}
