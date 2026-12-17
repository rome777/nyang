import {put,list} from '@vercel/blob'
import {createHash} from 'node:crypto'
export const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,20)
const valid=x=>Number.isFinite(x)&&x>=0&&x<1000000?x:null
export function clean(r){
 if(!['local','official'].includes(r.source)||!Number.isInteger(r.no)||r.no<1||!['practice','contest','local'].includes(r.mode))throw Error('invalid')
 const timings=r.timing||{}
 return {source:r.source,mode:r.mode,no:r.no,at:r.at===null?null:Math.min(Number(r.at)||Date.now(),Date.now()),id:hash(r.id),question:hash(r.question),
 version:/^[a-f0-9]{7,12}$/.test(r.version)?r.version:'미확인',model:/^gpt[-.a-z0-9]{2,25}$/.test(r.model)?r.model:'미확인',
 elapsed:valid(r.elapsed),correct:typeof r.correct==='boolean'?r.correct:null,points:valid(r.points),
 capture:valid(timings.capture),ai:valid(timings.ai),check:valid(timings.check),attempts:valid(timings.attempts)}
}
export async function save(record){
 const r=clean(record)
 const path='v1/'+r.source+'/'+r.id+'/'+Buffer.from(JSON.stringify(r)).toString('base64url')+'.json'
 await put(path,'{}',{access:'private',allowOverwrite:true,addRandomSuffix:false})
}
export async function records(source){
 const found=new Map()
 let cursor
 do{
  const p=await list({prefix:'v1/'+source+'/',cursor,limit:1000})
  for(const b of p.blobs){
   const r=JSON.parse(Buffer.from(b.pathname.split('/').pop().slice(0,-5),'base64url').toString())
   const old=found.get(r.id)
   if(!old||old.correct==null&&r.correct!=null||old.elapsed==null&&r.elapsed!=null)found.set(r.id,r)
  }
  cursor=p.hasMore?p.cursor:null
 }while(cursor)
 return [...found.values()].sort((a,b)=>b.at-a.at)
}
export async function observe(ai,version,capture){
 const read=async()=>{const r=await fetch('https://ai-cheating-contest-999432383179.asia-northeast3.run.app/api/state',{signal:AbortSignal.timeout(3500)});if(!r.ok)throw Error('state');return r.json()}
 const initial=await read()
 if(!initial.question_no||initial.phase!=='open')return
 const started=Date.now()-(initial.question_seconds*1000-initial.remaining_ms)
 const question=hash([initial.text,initial.choices])
 const id=hash([initial.mode,initial.question_no,question,Math.round(started/10000)])
 for(const delay of [1500,Math.max(0,initial.remaining_ms-900)]){
  await new Promise(done=>setTimeout(done,delay))
  const s=await read()
  if(s.mode!==initial.mode||s.question_no!==initial.question_no||hash([s.text,s.choices])!==question)return
  const row=s.slots?.find(x=>Number(x.slot)===10)
  if(!row||!Number(row.choice))continue
  await save({id,question,at:started,no:s.question_no,mode:s.mode,source:'official',elapsed:row.elapsed,points:row.points,correct:row.correct,version,model:process.env.NYANG_MODEL||'gpt-4.1-mini',timing:{ai,capture}})
  if(typeof row.correct==='boolean')return
 }
}
