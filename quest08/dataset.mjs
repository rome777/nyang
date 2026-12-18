import {parse,sample} from '../quiz.mjs'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export const ids=[2,3,4,6,9,14,15,19,5,7,12,17]
export const bank=parse(sample)
export const digest=x=>createHash('sha256').update(x).digest('hex')
if(process.argv.includes('--freeze')){
 const rows=['official','local'].flatMap(src=>JSON.parse(readFileSync('.expo/quest-'+src+'.json')))
 const records=rows.map(({id,no,mode,correct,ai,attempts,elapsed,version,question})=>{
  const {title,options}=bank[no-1]||{}
  const same=mode==='local'&&digest(JSON.stringify(digest(JSON.stringify([title,options])))).slice(0,20)===question
  return {id:id.slice(0,10),no,mode,correct,ai,attempts,elapsed,version:version.slice(0,7),same}
 })
 assert.equal(new Set(records.map(r=>r.id)).size,records.length)
 const dataset=ids.map((no,i)=>{
  const group=i<8?'문제':'정상'
  const r=records.find(x=>x.version===(i<8?'47256ee':'c15f00f')&&x.no===no&&x.same)
  assert.ok(r&&r.attempts===1&&(i<8?r.ai<1000:r.correct&&r.ai>1000))
  return {no,id:r.id,group,ai:r.ai}
 })
 writeFileSync('quest08/dataset.json',JSON.stringify(dataset,null,2))
 const lines=records.map(r=>'| <a id="t'+r.id+'"></a>'+[r.id,r.mode,r.version,r.no,r.correct==null?'미확인':r.correct?'정답':'오답',r.ai??'—',r.elapsed??'—',r.attempts??'—',r.same?'일치':'—'].join(' | ')+' |')
 writeFileSync('quest08/TRACES.md',['# 분석 시점의 제출 기록','', '12월 18일 읽은 서버별 기록이다. ID는 공개 통계 해시 앞 10자이며 이 표 안에서 서로 다르다. 공식 문제 원문과 참가자 정보는 수집하지 않았다. 로컬 문제와 보기 순서가 저장소의 연습 문제와 일치하는지는 해시로 비교했다. AI는 공식에서 서버 호출, 로컬에서 마지막 요청 왕복이다. 시도는 촬영 횟수로 한 사진의 모델 호출 수와 다르다.', '', '| ID | 구분 | 소스 | 번호 | 결과 | AI ms | 접수 초 | 시도 | 연습 문제 |','|---|---|---|---:|---|---:|---:|---:|---|',...lines,''].join('\n'))
 for(const [name,rs] of Object.entries(Object.groupBy(records,r=>r.mode))){
  console.log(name,rs.length,rs.filter(r=>r.correct===false).length,rs.filter(r=>r.elapsed>3).length,rs.filter(r=>r.same).length,rs.filter(r=>r.attempts>1).length)
 }
}
