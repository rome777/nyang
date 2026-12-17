import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {models} from './models.mjs'
import {median} from './cloud/public/stats.mjs'
const load=name=>JSON.parse(readFileSync('.expo/'+name+'.json','utf8'))
const save=(name,value)=>writeFileSync('cloud/public/'+name+'.json',JSON.stringify(value))
function score(r){
 assert(Number.isInteger(r.ms)&&r.ms>=0&&r.ms<60000)
 assert(typeof r.correct==='boolean'&&typeof r.read==='boolean'&&(!r.correct||r.read))
 return {input:r.input,output:r.output,ms:r.ms,read:r.read,correct:r.correct,error:!!r.error,retry:!!r.retry}
}
function group(rows,keys=models){
 assert.equal(rows.length,20)
 return rows.map(({n,models:entries},i)=>{
  assert.equal(n,i+1)
  return {n,models:Object.fromEntries(keys.map(m=>[m,score(entries[m])]))}
 })
}
function stats(rows){
 for(const m of Object.keys(rows[0].models)){
  const a=rows.map(r=>r.models[m])
  console.log(m,a.filter(r=>r.read).length,a.filter(r=>r.correct).length,median(a.map(x=>x.ms)),a.map(x=>x.ms).sort((x,y)=>x-y)[17],a.filter(x=>x.retry).length)
 }
}
const synthetic=group(load('models'),models.slice(0,4))
stats(synthetic)
const output={synthetic,detail:group(load('detail'),[models[0],models[4]]),luna:group(load('luna'),[models[0],models[5],models[6]])}
stats(output.detail)
stats(output.luna)
if(process.argv.includes('--device')){
 const data=load('device104')
 assert.equal(data.length,40)
 output.phone=group(data.filter(x=>!x.old))
 stats(output.phone)
 output.captures=data.map(r=>{
  assert(['fallback',r.old?'legacy':'preview'].includes(r.method))
  return {...score(r),n:r.n,ai:r.ai,old:r.old,fallback:r.method==='fallback'}
 })
 for(const old of [true,false]){
  const a=output.captures.filter(r=>r.old===old)
  assert(a.every((r,i)=>r.n===i+1))
  console.log(old?'1.0.3':'1.0.4',a.filter(r=>r.correct).length,median(a.map(r=>r.ms)),a.filter(r=>r.fallback).length)
 }
}
save('models',output)
