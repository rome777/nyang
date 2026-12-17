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
