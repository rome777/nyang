import {chromium} from 'playwright-core'
import {compareModels} from './models.mjs'
import {parse,sample} from './quiz.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const compareDetail=process.argv.includes('--detail')
const luna=process.argv.includes('--luna')
const output=luna?'.expo/luna.json':compareDetail?'.expo/detail.json':'.expo/models.json'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage()
const rows=process.argv.includes('--resume')?JSON.parse(readFileSync(output)):[]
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
 const row={n,models:await compareModels(image,n,q.answer,luna?['gpt-4.1-mini','gpt-6-luna','gpt-5.6-luna']:compareDetail?['gpt-4.1-mini','gpt-4.1-mini low']:undefined)}
 rows.push(row);console.log(n,Object.values(row.models).map(x=>x.ms),Object.values(row.models).map(x=>+x.correct));writeFileSync(output,JSON.stringify(rows))
}
}finally{await browser.close()}
