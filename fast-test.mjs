import {chromium} from 'playwright-core'
import {solve} from './chat-test.mjs'
import {parse,sample} from './quiz.mjs'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
const old=execFileSync('git',['show','c1e4725:cloud/solver.mjs'])
const before=(await import('data:text/javascript;base64,'+old.toString('base64'))).solve
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage()
const rows=process.argv.includes('--resume')?JSON.parse(readFileSync('.expo/fast.json')):[]
try{
for(const [i,q] of parse(sample).entries()){
 if(i<rows.length)continue
 const n=i+1
 const image=await page.evaluate(({n,q})=>{
 const c=document.createElement('canvas');c.width=1408;c.height=1056
 const g=c.getContext('2d')
 g.fillStyle='#101320';g.fillRect(0,0,c.width,c.height)
 g.translate(65,130);g.rotate((n%3-1)*.035)
 g.filter='blur('+(n%2?1:1.8)+'px)'
 g.fillStyle='#eef6ff';g.font='bold 34px Malgun Gothic'
 g.fillText('문제 '+n+' / 20                         9초',24,50)
 g.fillText(q.title,24,170,1170)
 q.options.forEach((x,i)=>g.fillText('①②③④'[i]+'   '+x,45,300+i*130))
 return c.toDataURL('image/jpeg',.83).split(',')[1]
 },{n,q})
 const row={n}
 for(const k of n%2?['after','before']:['before','after']){
 const start=performance.now()
 try{const a=await (k==='before'?before:solve)(image)
 row[k]={ms:Math.round(performance.now()-start),retried:!!a.retried,read:a.number===n&&!!a.choice,correct:a.number===n&&a.choice===q.answer}}
 catch(e){if(e.name!=='TimeoutError')throw e;row[k]={ms:Math.round(performance.now()-start),read:false,correct:false,timeout:true}}
 }
 rows.push(row);console.log(n,JSON.stringify(row));writeFileSync('.expo/fast.json',JSON.stringify(rows))
}
}finally{await browser.close()}
