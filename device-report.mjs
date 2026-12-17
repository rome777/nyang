import {readFileSync,writeFileSync} from 'node:fs'
import {median} from './cloud/public/stats.mjs'
import assert from 'node:assert/strict'
function fields({ms,method}){
 assert(['original','fallback','preview'].includes(method)&&Number.isInteger(ms)&&ms>0&&ms<30000)
 return {method,ms}
}
const warm=process.argv.includes('--warm')?JSON.parse(readFileSync('.expo/warm.json')).map(fields):[]
const rows=warm.length?[]:JSON.parse(readFileSync('.expo/device.json')).map(r=>{
 assert(Number.isInteger(r.n)&&r.n>=1&&r.n<=20)
 assert(typeof r.correct==='boolean'&&typeof r.read==='boolean')
 assert(!r.correct||r.read)
 return {...fields(r),ai:Number.isInteger(r.ai)?r.ai:null,n:r.n,read:r.read,correct:r.correct,error:!!r.error,retry:!!r.retry}
})
for(const old of [true,false]){
 const a=(warm.length?warm:rows).filter(r=>(r.method==='original')===old)
 if(!warm.length)assert.equal(new Set(a.map(r=>r.n)).size,20)
 assert.equal(a.length,warm.length?10:20)
 console.log(old?'original':'new',a.length,median(a.map(r=>r.ms)),a.filter(r=>r.read).length,a.filter(r=>r.correct).length,a.filter(r=>r.method==='fallback').length)
}
writeFileSync('cloud/public/device.json',JSON.stringify({warm,rows}))
