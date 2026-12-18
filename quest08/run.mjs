import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {solve,warm} from '../cloud/solver.mjs'
import {bank,digest} from './dataset.mjs'
import {median} from '../cloud/public/stats.mjs'
import assert from 'node:assert/strict'
const post=process.argv.includes('--post')
if(!process.argv.includes('--paid'))throw Error('실제 모델 요청에는 --paid 필요')
const input=JSON.parse(readFileSync('quest08/dataset.json'))
const tasks=post?JSON.parse(readFileSync('.expo/quest-new.json')):input.map(r=>({...bank[r.no-1],...r}))
const cap=post?32:44
const output='quest08/'+(post?'post':'experiment')+'.json'
const rows=existsSync(output)?JSON.parse(readFileSync(output)):[] // 이미 완료한 요청은 재전송하지 않는다.
const budget=()=>rows.reduce((s,x)=>s+x.calls,0)
const deploy='https://nyang-speed-10.vercel.app/api'
const fingerprint=digest(readFileSync('cloud/solver.mjs')).slice(0,12)
const revision=post?execFileSync('git',['rev-parse','--short=10','HEAD'],{encoding:'utf8'}).trim():fingerprint
const headers=post?{'Content-Type':'application/json',Authorization:'Bearer '+readFileSync('.env.device','utf8').trim()}:{}
if(!post){assert.equal(process.env.NYANG_MODEL||'gpt-4.1-mini','gpt-4.1-mini');await warm()}
if(post){
 assert.equal(tasks.length,8)
 assert.equal(new Set(tasks.map(x=>x.title)).size,8)
 for(const q of tasks){
  assert(!bank.some(b=>b.title===q.title))
  assert(Number.isInteger(q.no)&&q.no>0&&q.no<=20&&q.options.length===4&&[1,2,3,4].includes(q.answer))
 }
 assert((await fetch(deploy+'/health',{headers})).ok)
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 for(const [idx,q] of tasks.entries()){
  const image=await page.evaluate(({title,options,no})=>{
   const canvas=document.createElement('canvas')
   canvas.width=1024;canvas.height=768
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#101723';ctx.fillRect(0,0,1024,768)
   ctx.fillStyle='#a6f7cf';ctx.font='bold 31px Malgun Gothic'
   ctx.fillText('문제 '+no+' / 20',50,70)
   ctx.fillStyle='white';ctx.fillText(title,50,183,920)
   options.forEach((x,i)=>ctx.fillText('①②③④'[i]+'    '+x,64,319+i*108,900))
   return canvas.toDataURL('image/jpeg',.88).split(',')[1]
  },q)
  const frame=digest(image).slice(0,16)
  for(const version of (idx%2?['v2','v1']:['v1','v2'])){
   const id=(post?'N':'D')+String(idx+1).padStart(2,'0')+'-'+version
   const prev=rows.find(x=>x.id===id)
   if(prev){assert.equal(prev.frame,frame);assert.equal(prev.revision,revision);continue}
   if(budget()+4>cap)throw Error('호출 상한 도달')
   let calls=0,res,ms
   const at=new Date().toISOString()
   const start=performance.now()
   if(post){
    const response=await fetch(deploy+'/solve',{method:'POST',headers,body:JSON.stringify({evaluation:version,image}),signal:AbortSignal.timeout(18000)})
    if(!response.ok)throw Error('배포 서버 HTTP '+response.status)
    res=await response.json()
    assert.equal(res.version,version);assert.equal(res.revision,revision);assert.equal(res.model,'gpt-4.1-mini')
    calls=res.calls;ms=res.ms
   }else{
    try{res=await solve(image,undefined,{control:version==='v1',onDispatch:()=>calls++})}
    catch(e){res={error:e.name}}
    ms=Math.round(performance.now()-start)
   }
   const correct=res.number===q.no&&res.choice===q.answer
   const row={id,version,revision,frame,at,group:q.group||'신규',calls,ms,correct,retry:!!res.retried,error:res.error||null}
   rows.push(row);writeFileSync(output,JSON.stringify(rows,null,2)+'\n')
   console.log(id,ms,calls,correct)
  }
 }
}finally{await browser.close()}
const [a,b]=['v1','v2'].map(v=>{
 const data=rows.filter(r=>r.version===v)
 assert.equal(data.length,tasks.length)
 const times=data.map(x=>x.ms).sort((x,y)=>x-y)
 return {calls:data.reduce((s,x)=>s+x.calls,0),dup:data.filter(x=>x.calls>1).length,correct:data.filter(x=>x.correct).length,normal:data.filter(x=>x.group==='정상'&&x.correct).length,median:median(times),p90:times[Math.ceil(times.length*.9)-1]}
})
console.log({a,b})
assert(b.calls<=a.calls*.75&&b.correct>=a.correct,'호출 수 또는 정답 수 기준 미달')
if(!post)assert(b.normal===4&&b.median-a.median<=200&&b.p90-a.p90<=700,'정상군 또는 지연 기준 미달')
