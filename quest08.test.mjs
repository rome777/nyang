import {readFileSync} from 'node:fs'
import {solve} from './cloud/solver.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const data=JSON.parse(readFileSync(new URL('quest08/dataset.json',import.meta.url)))
const ok=()=>({ok:true,json:()=>({output:[{content:[{type:'output_text',text:'1:2'}]}]})})
test('저장된 12건의 지연 재생과 예비 요청 취소',async()=>{
 const replay=async (row,control)=>{
  let count=0
  const answer=await solve('jpg',async(_,init)=>{
   count++
   return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>resolve(ok()),row.ai)
    init.signal.addEventListener('abort',()=>{clearTimeout(t);reject(init.signal.reason)},{once:true})
   })
  },{control})
  assert.equal(answer.choice,2)
  assert.equal(count,control||row.ai>=1000?2:1)
 }
 await Promise.all(data.flatMap(r=>[replay(r,true),replay(r,false)]))
})
test('빠른 성공 뒤 1초가 지나도 예비 요청이 시작되지 않는다',async()=>{
 let calls=0
 await solve('jpg',async()=>{calls++;return ok()},{control:false})
 await new Promise(r=>setTimeout(r,1050))
 assert.equal(calls,1)
})
test('첫 연결 오류는 지연을 기다리지 않고 보완한다',async()=>{
 let calls=0
 const a=await solve('jpg',async()=>{if(++calls===1)throw Error('offline');return ok()},{control:false})
 assert.equal(a.choice,2)
 assert.equal(calls,2)
})
test('운영 기본값은 동시 호출이고 빠른 첫 답에도 두 번 시작한다',async()=>{
 let calls=0
 await solve('jpg',async()=>{calls++;return ok()})
 assert.equal(calls,2)
})
test('개발·배포 뒤 비교 기록은 같은 이미지이며 정답 하락을 숨기지 않는다',()=>{
 for(const [file,size,change] of [['experiment',12,0],['post',8,-1]]){
  const rows=JSON.parse(readFileSync(new URL('quest08/'+file+'.json',import.meta.url)))
  const frames=Object.groupBy(rows,r=>r.frame)
  assert.equal(Object.keys(frames).length,size)
  for(const pair of Object.values(frames))assert.deepEqual(pair.map(r=>r.version).sort(),['v1','v2'])
  assert.equal(rows.reduce((s,r)=>s+(r.version==='v1'?-1:1)*Number(r.correct),0),change)
 }
})
