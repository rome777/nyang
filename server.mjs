import {record,flush} from './report-sync.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {contest,sample,parse} from './quiz.mjs'
import {solve} from './cloud/solver.mjs'
export {solve}
export async function submit({token,choice},request=fetch){
 if(typeof token!=='string'||!/^[A-Za-z0-9]{8}$/.test(token)||!Number.isInteger(choice)||choice<1||choice>4)throw Error('invalid')
 const response=await request('https://ai-cheating-contest-999432383179.asia-northeast3.run.app/api/answer',{
  method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(3500),body:JSON.stringify({token,choice})
 })
 return response.json()
}
export function makeServer(port=8791){
 const game=contest(Date.now,port===8791?record:undefined)
 const busy=new Set()
 const visitors=new Map()
 return createServer(async(req,res)=>{
  const finish=(code,data)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify(data))
  const host='127.0.0.1:'+port
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'")
  res.setHeader('Cache-Control','no-store')
  if(req.headers.host!==host|| (req.headers.origin && req.headers.origin!=='http://'+host))return finish(403,{})
  const resource=req.url.split('?')[0]
  if(req.method==='GET'&&['/','/host','/host.js','/client.js','/engine.js'].includes(resource)){
   res.writeHead(200,{'Content-Type':(resource.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8'})
   return res.end(readFileSync(new URL(resource==='/'?'index.html':resource==='/host'?'host.html':resource.slice(1),import.meta.url)))
  }
  if(req.method==='GET'&&req.url.startsWith('/presence?')){
   const params=new URL(req.url,'http://'+host).searchParams
   const id=params.get('id'),seat=Number(params.get('seat'))
   if(!id||id.length>64||!Number.isInteger(seat)||seat<0||seat>20)return finish(400,{})
   if(seat)visitors.set(id,{seat,at:Date.now()})
   else visitors.delete(id)
   return finish(200,{seat})
  }
  if(req.method==='GET'&&req.url==='/state'){
   for(const [id,v] of visitors)if(Date.now()-v.at>4000)visitors.delete(id)
   const q=game.state()
   const connected=[...new Set([...q.participants,...Array.from(visitors.values(),v=>v.seat)])]
   return finish(200,{...q,connected})
  }
  if(req.method==='GET'&&req.url==='/events'){
   const controller=new AbortController()
   res.on('close',()=>controller.abort())
   res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'})
   res.flushHeaders()
   try{
    const stream=await fetch('https://ai-cheating-contest-999432383179.asia-northeast3.run.app/api/stream',{signal:controller.signal})
    if(!stream.ok)return res.end()
    let buffer=''
    const decoder=new TextDecoder()
    for await(const chunk of stream.body){
     buffer+=decoder.decode(chunk,{stream:true})
     const frames=buffer.split(/\r?\n\r?\n/)
     buffer=frames.pop()
     for(const f of frames){
      if(!/^event:\s*(round_start|snapshot|reveal|mode|final)\s*$/m.test(f))continue
      try{
       const v=JSON.parse(f.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join(''))
       const state=v.state||v
       const phase=({open:'live',lobby:'idle',revealed:'reveal',finished:'done'})[state.phase]
       const q=phase&&state.mode&&state.question_no!=null?{phase,mode:state.mode,no:state.question_no,round:state.mode+'-'+state.question_no,left:state.remaining_ms,seats:(state.slots||[]).filter(x=>Number(x.choice)>0).map(x=>Number(x.slot))}:null
       res.write('data: '+JSON.stringify(q)+'\n\n')
      }catch{res.write('data: null\n\n')}
     }
    }
   }catch{}finally{res.end()}
   return
  }
  if(req.method==='GET'&&req.url==='/official-status'){
   try{
    const r=await fetch('https://ai-cheating-contest-999432383179.asia-northeast3.run.app/api/state',{signal:AbortSignal.timeout(2700)})
    if(!r.ok)throw Error()
    const {phase,mode,question_no:no,remaining_ms:left,slots=[]}=await r.json()
    const submitted=slots.filter(s=>[1,2,3,4].includes(Number(s.choice))).map(s=>Number(s.slot))
    return finish(200,{phase:({open:'live',lobby:'idle',revealed:'reveal',finished:'done'})[phase]||'idle',mode,no,round:mode+'-'+no,seats:submitted,submitted,left})
   }catch{return finish(503,{})}
  }
  if(req.method==='GET'&&req.url.startsWith('/signal')){
   const params=new URL(req.url,'http://'+host).searchParams
   game.presence(Number(params.get('seat')),params.has('leave'))
   const {phase,round,no,rows,left}=game.state()
   return finish(200,{phase,round,no,left,seats:rows.map(x=>x.seat)})
  }
  if(req.method==='GET'&&req.url==='/sample')return finish(200,{text:sample})
  if(req.url==='/health')return finish(200,{ready:!!process.env.OPENAI_API_KEY})
  const native=!req.headers.origin&&req.headers['x-nyang-app']==='expo'
  if(req.method!=='POST'||!['/seat','/solve','/answer','/api/answer','/control','/validate'].includes(req.url)||req.headers['content-type']!=='application/json'||(req.url!=='/api/answer'&&!native&&req.headers.origin!=='http://'+host))return finish(404,{})
  let solving=false
  try{
   let body=''
   for await(const chunk of req){body+=chunk;if(body.length>4000000)return finish(413,{})}
   let data
   try{data=JSON.parse(body)}catch{}
   if(!data||typeof data!=='object')return finish(400,{ok:false,error:'invalid_request',message:'JSON 객체가 필요합니다.'})
   if(req.url==='/seat'){
    if(data.seat!==10)return finish(400,{})
    const token=JSON.parse(readFileSync(new URL('.env.seats',import.meta.url),'utf8'))[data.seat]
    if(!token)return finish(404,{})
    let device
    if(native){try{device=readFileSync(new URL('.env.device',import.meta.url),'utf8').trim()}catch{}}
    return finish(200,{token,device,seat:10,base:process.env.NYANG_CLOUD_URL})
   }
   if(req.url==='/control'||req.url==='/validate'){
    try{return finish(200,req.url==='/control'?game.control(data):{count:parse(data.text).length})}
    catch(e){return finish(400,{message:e.message})}
   }
   if(req.url==='/api/answer'){
    const result=game.answer(data)
    return finish(result.ok?200:result.error==='unknown_token'?401:result.error.startsWith('invalid_')?400:409,result)
   }
   if(req.url==='/answer'){
    if(data.mode!=='contest'||data.token!==JSON.parse(readFileSync(new URL('.env.seats',import.meta.url),'utf8'))[10])return finish(400,{})
    return finish(200,await submit(data))
   }
   const channel=Number.isInteger(data.localSeat)&&data.localSeat>=1&&data.localSeat<=20?String(data.localSeat):'main'
   if(busy.has(channel)||!process.env.OPENAI_API_KEY)return finish(503,{})
   solving=channel;busy.add(channel)
   const {image}=data
   if(typeof image!=='string'||!image.startsWith('/9j/'))return finish(400,{})
   finish(200,await solve(image))
  }catch(e){console.warn(e.message.startsWith('AI HTTP')?e.message:'판독 실패');finish(502,{})}
  finally{if(solving)busy.delete(solving)}
 })
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 setInterval(flush,30000).unref()
 makeServer().listen(8791,'127.0.0.1',()=>console.log('냥이냥이 http://127.0.0.1:8791/host'))
}
