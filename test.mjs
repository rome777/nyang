import test from 'node:test'
import assert from 'node:assert/strict'
import {scanner,fingerprint,distance} from './engine.js'
import {solve,submit} from './server.mjs'
import {contest,sample,parse} from './quiz.mjs'
test('연습 시간 상한, 빈 방, 시간 초과와 이전 답 차단',()=>{
 let clock=0
 const game=contest(()=>clock)
 assert.equal(parse(sample).length,20)
 assert.throws(()=>parse('bad'))
 const q=game.control({action:'start',seconds:60,text:sample})
 assert.equal(q.duration,10)
 clock=9999
 assert.equal(game.state().no,1)
 clock=10000
 assert.equal(game.state().no,2)
 assert.equal(game.answer({token:'LOCAL001',choice:1,round:q.round}).error,'time_over')
})
test('한 명만 접속했을 때 제출 즉시 전환, 마지막 문제에서 종료',()=>{
 const game=contest()
 game.presence(10)
 let q=game.control({action:'start',seconds:10,text:sample.split('\n').slice(0,2).join('\n')})
 const send=()=>game.answer({token:'LOCAL010',choice:1,round:q.round})
 assert.equal(send().question_no,1)
 assert.equal(send().error,'time_over')
 q=game.state()
 assert.equal(q.no,2)
 assert.equal(send().correct,false)
 assert.equal(game.state().phase,'done')
})
test('여러 명이면 모두 제출할 때까지 대기, 오답도 제출로 인정',()=>{
 let clock=0
 const game=contest(()=>clock)
 game.presence(1);game.presence(2)
 const {round}=game.control({action:'start',seconds:10,text:sample})
 const send=(choice,token='LOCAL001')=>game.answer({token,choice,round})
 assert.equal(send('1').error,'invalid_request')
 assert.equal(send(1).points,1000)
 assert.equal(send(2).error,'already_answered')
 clock=1000
 assert.equal(game.state().no,1)
 assert.equal(game.state().answer,null)
 assert.equal(send(3,'LOCAL002').points,0)
 assert.equal(game.state().no,2)
 assert.equal(game.state().past[0].rows.length,2)
})
test('접속이 끊긴 자리는 대기 명단에서 해제',()=>{
 let clock=0
 const game=contest(()=>clock)
 game.presence(10);game.presence(2)
 const {round}=game.control({action:'start',seconds:10,text:sample})
 game.answer({token:'LOCAL010',choice:1,round})
 clock=3600;game.presence(10)
 assert.equal(game.state().no,2)
})
const a=[1,0],b=[0,1]
const good={key:'1',number:1,choice:2,remaining:50}
test('resume with same screen keeps submission lock',async()=>{
 const history={}
 let count=0
 for(let i=0;i<2;i++){
  const h=scanner({history,solve:async()=>good,send:()=>count++,status:()=>{}})
  for(const f of [a,a,a])await h.frame(f)
  h.stop()
 }
 assert.equal(count,1)
})
function harness(fn=async()=>good,send,now){
 const sent=[],events=[]
 const scan=scanner({solve:fn,send:send||((c)=>sent.push(c)),status:s=>events.push(s),now})
 return {...scan,sent,events}
}
test('stable frames only, once per question',async()=>{
 const h=harness(async fp=>({...good,key:fp===a?'1':'2'}))
 for(const f of [null,a,b,a])await h.frame(f,f)
 assert.equal(h.events.includes('풀이 중'),false)
 for(const f of [a,a,a,null,a,a,b,b,b,b])await h.frame(f,f)
 assert.deepEqual(h.sent,[2,2])
})
test('late answer after transition ignored',async()=>{
 let release
 const h=harness(fp=>fp===a?new Promise(r=>release=r):Promise.resolve({...good,key:'2',choice:4}))
 for(const f of [a,a,b,b])await h.frame(f,f)
 release(good)
 await h.frame(b,b)
 assert.deepEqual(h.sent,[4])
})
test('no submit for unreadable or expired questions',async()=>{
 for(const x of [{choice:0},{choice:'2'},{remaining:0},{key:''}]){
 const h=harness(async()=>({...good,...x}))
 for(let i=0;i<6;i++)await h.frame(a)
 assert.deepEqual(h.sent,[])
 }
})
test('network uncertainty never triggers resubmission',async()=>{
 let n=0
 const h=harness(undefined,async()=>{n++;throw Error()})
 for(const f of [a,a,a,null,b,b,b,a,a,a])await h.frame(f)
 assert.equal(n,1)
})
test('no answer when paused',async()=>{
 const h=harness()
 await h.frame(a);await h.frame(a);h.stop();await h.frame(a)
 assert.deepEqual(h.sent,[])
})
test('blank frame and changing clock',()=>{
 const data=new Uint8Array(288*192*4)
 const fp=()=>fingerprint({width:288,height:192,data})
 assert.equal(fp(),null)
 for(let i=288*40;i<288*140;i+=7)data[i*4+1]=255
 const x=fp()
 data.fill(255,0,288*10*4)
 assert.equal(distance(x,fp()),0)
})
test('mock AI and contest payload, no real HTTP',async()=>{
 const result=await solve('jpeg',async()=>({ok:true,json:()=>({output:[{content:[{type:'output_text',text:'1:2'}]}]})}))
 const token='TEST0000'
 await submit({token,choice:result.choice},async(url,opt)=>{
 assert.deepEqual(JSON.parse(opt.body),{token,choice:2})
 return {json:()=>({ok:true})}})
 await assert.rejects(submit({token,choice:5},()=>assert.fail()))
})

import {authorized} from './cloud/auth.mjs'
test('기기 인증키가 없거나 틀리면 API 차단',()=>{
 const old=process.env.NYANG_DEVICE
 const req={headers:{authorization:'Bearer '+'x'.repeat(64)}}
 try{
  delete process.env.NYANG_DEVICE
  assert.equal(authorized(req),false)
  process.env.NYANG_DEVICE='y'.repeat(64)
  assert.equal(authorized(req),false)
  process.env.NYANG_DEVICE='x'.repeat(64)
  assert.equal(authorized(req),true)
 }finally{if(old===undefined)delete process.env.NYANG_DEVICE;else process.env.NYANG_DEVICE=old}
})
test('그루 10 외의 자리 및 잘못된 입력 차단',async()=>{
 const {makeServer}=await import('./server.mjs')
 const server=makeServer(18893)
 await new Promise(done=>server.listen(18893,'127.0.0.1',done))
 try{
  for(const [path,data] of [['/seat',{seat:9}],['/seat',{seat:11}],['/seat',{seat:'10'}]]){
   const response=await fetch('http://127.0.0.1:18893'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Nyang-App':'expo'},body:JSON.stringify(data)})
   assert.equal(response.status,400)
  }
 }finally{server.close()}
})
test('AI 요청은 번호와 정답만 생성하고 판독 불가를 구분한다',async()=>{
 const answer=await solve('mock',async(_,opts)=>{
  const request=JSON.parse(opts.body)
  assert.equal(request.max_output_tokens,16)
  return {ok:true,json:()=>({output:[{content:[{type:'output_text',text:'0:0'}]}]})}
 })
 assert.equal(answer.choice,0)
})

import {paired,summary} from './cloud/public/stats.mjs'
test('동일 출처와 모드, 공통 문제만 비교하고 미채점은 제외',()=>{
 const first={source:'local',mode:'local',question:'a',version:'A',elapsed:5,correct:false,ai:3000}
 const rows=[first,{...first,version:'B',elapsed:2,correct:true,ai:1200},{...first,version:'B',elapsed:9,correct:null},{...first,question:'b',elapsed:8}]
 assert.equal(summary(rows).graded,3)
 const r=paired(rows,'A','B')
 assert.equal(r.n,1)
 assert.equal(r.elapsed,-3)
 assert.equal(r.accuracy,100)
 assert.equal(r.ai,-1800)
 assert.equal(r.capture,null)
})
import {focusScore} from './engine.js'
test('흐린 경계보다 선명한 글자 경계를 우선한다',()=>{
 const score=row=>focusScore({width:7,height:5,data:Array(5).fill(row.flatMap(x=>[x,x,x,255])).flat()})
 assert.ok(score([0,0,0,255,255,255,255])>score([0,0,64,128,192,255,255]))
})
test('시간 초과 시 같은 사진을 한 번만 재요청한다',async()=>{
 let calls=0
 const a=await solve('jpeg',async()=>{
  if(++calls===1)throw new DOMException('timeout','TimeoutError')
  return {ok:true,json:()=>({output:[{content:[{type:'output_text',text:'12:3'}]}]})}
 })
 assert.equal(calls,2)
 assert.equal(a.number,12)
 assert.equal(a.choice,3)
 assert.equal(a.retried,true)
})
test('형식이 깨진 응답은 제출하지 않는다',async()=>{
 const a=await solve('jpeg',async()=>({ok:true,json:()=>({output:[{content:[{type:'output_text',text:'12:5'}]}]})}))
 assert.equal(a.choice,0)
})
test('전체 시간은 같은 제출의 촬영과 AI를 합친 뒤 중앙값을 구한다',()=>{
 const r=summary([{capture:100,ai:900},{capture:500,ai:500},{capture:90,ai:50},{ai:100}])
 assert.equal(r.total,1000)
 assert.equal(summary([{capture:null,ai:30}]).total,null)
})
