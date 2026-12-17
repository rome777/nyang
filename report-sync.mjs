import {appendFileSync,readFileSync,existsSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const queue=new URL('.env.reports',import.meta.url)
let active=false,version
export function record(row){
 if(!version){
  try{version=execFileSync('git',['rev-parse','--short=10','HEAD'],{cwd:new URL('.',import.meta.url),encoding:'utf8'}).trim()}catch{version='unknown'}
 }
 appendFileSync(queue,JSON.stringify({...row,version,model:process.env.NYANG_MODEL||'gpt-4.1-mini'})+'\n')
 void flush()
}
export async function flush(){
 if(active||!existsSync(queue))return
 active=true
 try{
  let batch=readFileSync(queue,'utf8').trim().split('\n').filter(Boolean)
  for(const body of batch){
   const key=readFileSync(new URL('.env.device',import.meta.url),'utf8').trim()
   const r=await fetch('https://nyang-speed-10.vercel.app/api/report',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body,signal:AbortSignal.timeout(8000)})
   if(!r.ok)break
   writeFileSync(queue,readFileSync(queue,'utf8').replace(body+'\n',''))
  }
 }catch{console.warn('통계 전송 대기')}finally{active=false}
}
