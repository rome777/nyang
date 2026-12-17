export const median=xs=>{
 const a=xs.filter(Number.isFinite).sort((x,y)=>x-y)
 return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null
}
export const totalMs=(capture,ai)=>Number.isFinite(capture)&&Number.isFinite(ai)?capture+ai:null
export function summary(rows){
 const scored=rows.filter(x=>typeof x.correct==='boolean')
 return {n:rows.length,total:median(rows.map(x=>totalMs(x.capture,x.ai))),graded:scored.length,accuracy:scored.length?100*scored.filter(x=>x.correct).length/scored.length:null,
 ...Object.fromEntries(['elapsed','capture','ai','check','attempts','points'].map(k=>[k,median(rows.map(x=>x[k]))]))}
}
// 가장 최근에 기록된 소스 버전. 버전 미확인 기록과 시각 미상 기록은 기준에서 뺀다.
export function latestVersion(rows){
 let best=null
 for(const r of rows)if(r.version&&r.version!=='미확인'&&Number.isFinite(r.at)&&(!best||r.at>best.at))best=r
 return best?.version??null
}
export function paired(rows,from,to){
 const groups=new Map()
 for(const r of rows){
  if(![from,to].includes(r.version)||typeof r.correct!=='boolean'||!Number.isFinite(r.elapsed))continue
  const k=[r.source,r.mode,r.question].join('/')
  if(!groups.has(k))groups.set(k,[[],[]])
  groups.get(k)[r.version===from?0:1].push(r)
 }
 const pairs=[...groups.values()].filter(([a,b])=>a.length&&b.length)
 function delta(k){
  const diff=pairs.map(([a,b])=>[summary(a)[k],summary(b)[k]]).filter(x=>x.every(Number.isFinite)).map(([x,y])=>y-x)
  if(!diff.length)return null
  return k==='accuracy'?diff.reduce((a,b)=>a+b,0)/diff.length:median(diff)
 }
 return {n:pairs.length,elapsed:delta('elapsed'),accuracy:delta('accuracy'),capture:delta('capture'),ai:delta('ai'),total:delta('total'),check:delta('check')}
}
// 한 번에 이어서 푼 문제 묶음(세트). 같은 출처·모드·버전에서 문제 번호가 다시 작아지거나
// 90초 넘게 끊기면 새 세트다. 같은 번호가 다시 오면 같은 세트의 중복 제출로 본다. 시각 미상 기록은 버전마다 한 세트로 묶는다.
const GAP=90000
export function sets(rows){
 const out=[],open=new Map()
 const timed=rows.filter(r=>Number.isFinite(r.at)).sort((a,b)=>a.at-b.at)
 for(const r of timed){
  const k=[r.source,r.mode,r.version].join('/'),cur=open.get(k),last=cur?.rows.at(-1)
  if(!cur||r.at-last.at>GAP||r.no<last.no){const s={key:k,source:r.source,mode:r.mode,version:r.version,start:r.at,rows:[]};out.push(s);open.set(k,s)}
  open.get(k).rows.push(r)
 }
 const loose=new Map()
 for(const r of rows.filter(r=>!Number.isFinite(r.at))){
  const k=[r.source,r.mode,r.version].join('/')
  if(!loose.has(k)){const s={key:k,source:r.source,mode:r.mode,version:r.version,start:null,rows:[]};loose.set(k,s);out.push(s)}
  loose.get(k).rows.push(r)
 }
 for(const s of out)s.rows.sort((a,b)=>a.no-b.no||(a.at||0)-(b.at||0))
 return out
}
// 제대로 푼 세트인가: 1번부터 마지막 번호(같은 출처·모드에서 본 가장 큰 번호)까지 빠짐없이 한 번씩,
// 채점된 답의 80% 이상 정답. 카메라가 화면을 못 봤거나 중간에 멈춘 세트를 걸러 낸다.
export function judge(list,all=list.flatMap(s=>s.rows)){
 const total=new Map()
 for(const r of all){const k=r.source+'/'+r.mode;total.set(k,Math.max(total.get(k)||0,r.no||0))}
 for(const s of list){
  const n=total.get(s.source+'/'+s.mode),nos=s.rows.map(r=>r.no),uniq=new Set(nos)
  const graded=s.rows.filter(r=>typeof r.correct==='boolean'),right=graded.filter(r=>r.correct).length
  s.total=n;s.reasons=[]
  if(s.version==='미확인'||!s.version)s.reasons.push('버전 미확인')
  if(uniq.size<nos.length)s.reasons.push('같은 문제 중복 제출')
  const missing=Array.from({length:n},(_,i)=>i+1).filter(i=>!uniq.has(i))
  if(missing.length)s.reasons.push(missing.length+'문제 빠짐')
  if(graded.length&&right/graded.length<.8)s.reasons.push('정답 '+right+'/'+graded.length)
  if(!graded.length)s.reasons.push('채점 결과 없음')
  s.ok=!s.reasons.length
 }
 return list
}
