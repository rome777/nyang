import {median,totalMs,summary,paired} from './stats.mjs'
const $=s=>document.querySelector(s)
const route=location.pathname.slice(1)||'local'
const official=route==='official'
for(const a of document.links)a.classList.toggle('on',a.pathname==='/'+route)
const num=(x,unit='',d=2)=>Number.isFinite(x)?x.toFixed(d)+unit:'—'
const signed=(x,u)=>x==null?'—':(x>0?'+':'')+num(x,u)
const tile=(label,v,note='')=>'<div class="tile"><small>'+label+'</small><span>'+v+'</span><small>'+note+'</small></div>'
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const format=t=>!t?"이관 · 시각 미상":new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
const ms=n=>Number.isFinite(n)?n+' ms':'—'
const duration=r=>ms(totalMs(r.ms,r.ai))
const combined=a=>ms(median(a.map(r=>totalMs(r.ms,r.ai))))
const history=await fetch('/versions.json').then(r=>r.json())
const bench=[
 ['GPT-4.1 mini · PC',[1945,827,645,738,691],[1,1,0,1,1]],
 ['GPT-4.1 · PC',[2570,634,794,781,589],[1,1,0,0,1]],
 ['GPT-4.1 mini · Vercel',[2125,1334,964,1244,1291],[1,1,0,0,1]]]
async function modelReport(){
 const {phone,synthetic,captures,detail,luna}=await fetch('/models.json').then(r=>r.json())
 function block(data,title){
  const keys=Object.keys(data[0].models)
  const shots=data===phone?captures.filter(x=>!x.old).map(x=>x.ms):[]
  const cost={'gpt-4.1-mini low':[.4,1.6],'gpt-4.1-mini':[.4,1.6],'gpt-6-luna':[.1,.5],'gpt-5.6-luna':[.2,1.2]}
  const entries=keys.map(key=>{
   const a=data.map(r=>r.models[key])
   const times=a.map(x=>x.ms).sort((x,y)=>x-y)
   const rates=cost[key]
   const price=rates&&a.every(x=>Number.isFinite(x.input)&&Number.isFinite(x.output))?'$'+(a.reduce((s,r)=>s+r.input*rates[0]+r.output*rates[1],0)/20000).toFixed(3):'—'
   return [key,a.filter(x=>x.correct).length,a.filter(x=>x.read).length,(times[9]+times[10])/2,times[17],a.filter(x=>x.retry).length,ms(median(a.map((x,i)=>totalMs(shots[i],x.ms)))),price]
  }).sort((x,y)=>y[1]-x[1]||x[3]-y[3])
  return '<h3>'+title+'</h3>'+table(['모델','정답','전체','촬영','AI','판독','AI 90백분위','재요청','1,000건 추정'],entries.map(([m,c,r,t,p,k,total,price])=>[m,c+'/20','<b>'+total+'</b>',ms(median(shots)),ms(t),r+'/20',ms(p),k+'회',price]))+
   '<details><summary>문항별 전체 시간과 AI 응답</summary>'+table(['번호',...keys],data.map(r=>[r.n,...keys.map(k=>{const a=r.models[k];return (shots.length?'전체 '+ms(totalMs(shots[r.n-1],a.ms))+' · 촬영 '+ms(shots[r.n-1])+' · ':'')+'AI '+a.ms+' ms · '+(a.error?'오류':!a.read?'판독 실패':a.correct?'정답':'오답')})]))+'</details>'
 }
 let html='<h2>모델 6종 비교 · 같은 사진, 같은 문제</h2><p>PC에서 Responses API로 문항마다 호출 순서를 바꾸고 같은 JPEG와 지시문을 사용했습니다. GPT-5와 6은 추론 강도 none, 나머지는 온도 0입니다. low는 같은 모델의 저해상도 입력입니다. 판독은 문항 번호 일치와 유효한 보기 반환을 뜻합니다. 전체는 각 사진의 촬영 시간과 AI 왕복 시간을 합한 뒤 구한 중앙값입니다. PC 생성 이미지는 촬영하지 않아 전체 시간이 없습니다. 1,000건 추정액은 단가를 확인한 세 모델의 성공 응답 토큰에 캐시 할인 전 표준 단가를 적용했습니다. 실패·중단된 호출 비용은 제외했습니다. 표준 요금은 <a href="https://developers.openai.com/api/docs/models/gpt-4.1-mini">4.1 mini</a> · <a href="https://developers.openai.com/api/docs/models/gpt-6-luna">6 Luna</a> · <a href="https://developers.openai.com/api/docs/models/gpt-5.6-luna">5.6 Luna</a>에서 확인할 수 있습니다.</p>'
 if(phone)html+='<p><b>속도 우선은 GPT-4.1 mini, 비용 우선은 GPT-6 Luna</b> · 실기기에서 둘 다 20문제를 맞혔습니다. PC 생성 이미지에서는 Luna가 1문제를 틀렸습니다.</p>'+block(phone,'갤럭시 S21 · 1.0.4 촬영 사진')
 html+=block(luna,'PC 생성 이미지 · 저가 모델 비교')+block(detail,'PC 생성 이미지 · 해상도 비교')
 html+=block(synthetic,'PC 생성 이미지 · 흐림과 기울기 적용')
 html+='<p>별도 호출 방식 비교에서도 GPT-4.1 mini의 Responses API를 유지했습니다. 생성 이미지 20장에서 Responses는 중앙값 726ms, 정답 20개였고 Chat Completions는 6,058.5ms, 정답 15개에 시간 초과 5개였습니다.</p>'
 $('#models').innerHTML=html
 if(captures){
  const groups=[true,false].map(old=>captures.filter(x=>x.old===old))
  const times=groups.map(a=>summary(a.map(x=>({capture:x.ms}))).capture)
  const faster=groups[0].filter((x,i)=>x.ms>groups[1][i].ms).length
  $('#current').innerHTML='<h2>갤럭시 S21 · 1.0.3 → 1.0.4</h2><p>두 번째 프레임 대기 중 첫 장의 선명도를 계산합니다. 1.0.4에서 두 방식을 번갈아 사용한 20문제 중 '+faster+'문제에서 더 빨랐습니다. 촬영 시간 중앙값 변화는 '+signed(times[1]-times[0],' ms')+'입니다.</p>'+table(['촬영 방식','전체','촬영','AI','첫 사진 판독','정답','일반 촬영 전환'],groups.map((a,i)=>[i?'1.0.4':'1.0.3','<b>'+combined(a)+'</b>',ms(times[i]),ms(summary(a).ai),a.filter(x=>x.read).length+'/20',a.filter(x=>x.correct).length+'/20',a.filter(x=>x.fallback).length+'회']))+'<p>전체는 문항마다 촬영과 AI 시간을 합산한 뒤 구한 중앙값입니다. 1.0.4에서 두 방식으로 찍은 사진을 PC에서 채점했습니다. 기준 모델 GPT-4.1 mini · 문제 시작 감지와 공식 서버 제출은 제외했습니다.</p><details><summary>문항별 전체 · 촬영 · AI 시간</summary>'+table(['번호','1.0.3','1.0.4'],groups[0].map((r,i)=>[r.n,...groups.map(a=>'전체 '+duration(a[i])+' · 촬영 '+ms(a[i].ms)+' · AI '+ms(a[i].ai))]))+'</details>'
 }
 if(['#models','#current','#device'].includes(location.hash))$(location.hash).scrollIntoView()
}
async function deviceReport(){
 const {warm,rows}=await fetch('/device.json').then(r=>r.json())
 const complete=rows.length===40
 const body=complete?rows:warm
 const groups=[body.filter(x=>x.method==='original'),body.filter(x=>x.method!=='original')]
 const time=a=>summary(a.map(x=>({capture:x.ms}))).capture
 const [before,after]=groups.map(time)
 const pair=groups.map((a,i)=>[i?'1.0.3 새 방식':'1.0.1 촬영 방식',a.length,'<b>'+combined(a)+'</b>',ms(time(a)),ms(summary(a).ai),complete?a.filter(r=>r.read).length+'/20':'미측정',complete?a.filter(r=>r.correct).length+'/20':'미측정'])
 const result=r=>'전체 '+duration(r)+' · 촬영 '+r.ms+' ms · AI '+num(r.ai,' ms',0)+' · '+(r.error?'요청 실패':!r.read?'판독 실패':r.correct?'정답':'오답')+(r.retry?' · AI 재요청':'')
 const detail=complete?'<details><summary>20문제별 결과</summary>'+table(['문항','기존','개선'],Array.from({length:20},(_,i)=>[i+1,...groups.map(a=>result(a.find(x=>x.n===i+1)))]))+'</details>':'<p>화면의 네 모서리가 모두 감지되지 않아 채점하지 않았습니다. 첫 두 장을 제외하고 정렬 단계에서 촬영한 시간만 표시합니다.</p>'
 const delta=before&&after?' · 촬영 중앙값 '+num(Math.abs(1-after/before)*100,'%',1)+(after<before?' 단축':' 증가'):''
  const same=complete&&groups.every(a=>a.every(r=>r.read&&r.correct))
 const headline=same?'<p><b>기존과 개선 모두 첫 사진 20개 중 20개 정답</b> · 기존 방식도 모두 판독했기 때문에 판독률 상승은 확인할 수 없습니다.</p>':''
 document.querySelector('#device').innerHTML='<h2>갤럭시 S21 실기기'+delta+'</h2>'+headline+'<p>2026.12.17 · SM-G991N · 소스 7ac82ec · Android 1.0.3에 기존 1.0.1의 사진 저장·크롭·재압축 코드를 함께 넣어 비교했습니다. 새 방식은 미리보기 두 장의 선명도를 비교해 바로 JPEG로 압축합니다.</p>'+table(['촬영 방식','표본','전체 중앙값','촬영 중앙값','AI 중앙값','첫 사진 판독','첫 사진 정답'],pair)+'<p>촬영 요청부터 전송용 이미지 준비까지 측정했습니다. 새 방식에서 일반 사진으로 전환한 횟수는 '+groups[1].filter(x=>x.method==='fallback').length+'회입니다.</p>'+detail+(complete?'<p>PC 화면의 연습 문제 20개를 후면 카메라로 촬영했습니다. 문제마다 기존 방식과 새 방식의 순서를 바꾸고 모서리 표시 4개를 확인했습니다. 촬영 후 사진을 PC에서 GPT-4.1 mini로 채점했습니다. AI 시간은 PC에서 API를 호출한 시간입니다. 휴대폰 업로드와 공식 접수 시간은 측정하지 않았습니다. 문제 번호가 일치하고 유효한 보기가 나오면 판독 성공입니다. 동일 사진 AI 재요청은 '+rows.filter(r=>r.retry).length+'회입니다. 재촬영과 공식 제출은 없습니다.</p>':'')
 if(location.hash==='#device')document.querySelector('#device').scrollIntoView()
}
async function experiment(){
 const [rows,pilot]=await Promise.all(['/compare.json','/pilot.json'].map(url=>fetch(url).then(r=>r.json())))
 const results=(data,k,label)=>{
  const a=data.map(x=>x[k])
  return [label,a.filter(x=>x.read&&!x.retried).length+'/20',a.filter(x=>x.correct).length+'/20',num(summary(a.map(x=>({ai:x.ms}))).ai,' ms',1),Math.max(...a.map(x=>x.ms))+' ms']
 }
 const cell=x=>x.ms+' ms · '+(x.timeout?'시간 초과':x.correct?'정답':'실패')+(x.retried?' (재요청)':'')
 document.querySelector('#device').insertAdjacentHTML('afterend','<section id="experiment"><h2>같은 사진 20장 · AI 처리 시간 24.3% 단축</h2><p>GPT-4.1 mini · PC에서 4:3 연습 화면에 흐림과 기울기를 적용했습니다. 문제마다 호출 순서를 교대했습니다. 촬영과 실제 제출 시간은 제외했습니다.</p>'+table(['조건','첫 요청 판독','정답','중앙값','최장'],[results(rows,'before','기존 ac7d971'),results(rows,'after','간결한 응답 + 재요청'),results(pilot,'before','예비 · 기존'),results(pilot,'after','예비 · 간결한 응답')])+'<p>20문제 중 14문제에서 단축됐습니다. 13번은 2.6초 뒤 같은 사진으로 한 번 더 요청했습니다. 첫 요청 판독은 문항 번호가 맞고 유효한 보기가 나온 경우입니다. 실물 카메라 인식률은 별도 측정이 필요합니다.</p><h2>웹 모의 카메라 · 10문제</h2><p>Chrome에서 같은 영상 생성 코드와 200ms 고정 모의 AI를 사용했습니다. 두 버전 모두 10건 제출에 성공했습니다. 단위는 중앙값입니다.</p>'+table(['조건','촬영 준비','제출 전 확인','모의 전체'],[['기존','100 ms','56.5 ms','363.5 ms'],['선명도 비교 + 새 프레임 감지','77 ms','28.5 ms','314 ms']])+'<details><summary>문항별 결과와 예비 실험</summary><p>예비 실험 5번은 시간 초과로 중단 후 해당 쌍부터 다시 실행했습니다. 최종 실험은 순서를 반대로 시작했습니다.</p>'+table(['문항','기존','개선','예비 기존','예비 변경'],rows.map((x,i)=>[x.n,cell(x.before),cell(x.after),cell(pilot[i].before),cell(pilot[i].after)]))+'</details></section>')
}
function versions(){
 $('#body').innerHTML='<h1>버전별 변경 기록</h1><section id="current"></section><section id="models"></section><section id="device"></section><p>앱 빌드와 소스 커밋은 별도로 관리합니다. 시각은 한국 기준입니다.</p><section><h2>동일 예시 5문제 · 실제 AI 호출</h2>'+table(['모델 · 경로','정답','중앙값','문제별 시간 (ms)'],bench.map(([name,t,c])=>[name,c.reduce((a,b)=>a+b)+'/5',num(summary(t.map(ai=>({ai}))).ai,' ms',0),t.join(' · ')]))+
 '<p>PC에서 만든 이미지로 측정한 풀이 요청 시간입니다. 촬영과 대회 제출은 포함하지 않습니다. 모델과 호출 경로, 지시문이 달라 차이의 원인을 한 가지로 단정할 수 없습니다. 세 조건 모두 3번 단위 계산에 실패했습니다.</p></section><section><h2>Android 배포</h2><article><b>1.0.5</b> · 촬영과 AI 왕복을 합친 전체 시간을 앱에 표시하고 제출 시간은 별도로 표시합니다.</article><article><b>1.0.4</b> · 첫 장의 선명도 계산과 프레임 대기를 겹치고 정답 공개 직후 4.5초 동안 상태 확인 간격을 320ms에서 160ms로 줄였습니다. 두 번째 촬영도 미리보기를 사용합니다.</article><article><b>1.0.3</b> · 카메라 모듈 직접 컴파일. 선명한 미리보기 선택, 메모리에서 JPEG 압축, 판독 실패 시 원본 사진 재촬영, 공식 제출 없는 USB 비교 모드.</article><article><b>1.0.2</b> · 실기기 확인에서 새 네이티브 메서드가 누락되어 기존 촬영으로 전환됐습니다. 개선 수치에서 제외했습니다.</article><article><b>1.0.1</b> · 세로 고정, 4:3 촬영, 사진 최대 1408×1056, 구간 시간 표시. 기존 기기 등록 유지.</article><article><b>1.0.0</b> · 가로 화면, 3:2 촬영, 그루 10 고정, 기기 보안 저장소와 클라우드 풀이 도입.</article></section><section><h2>소스 이력</h2>'+history.map(h=>'<article><b>'+h.name+'</b>　<code>'+h.id+'</code><p>'+h.change+'</p><small>'+h.test+'</small></article>').join('')+'</section>'
}
let all=[]
function render(){
 const rows=all.filter(r=>!official||!$('#mode').value||r.mode===$('#mode').value)
 const s=summary(rows)
 const vs=[...new Set(rows.map(r=>r.version))]
 const latest=rows.slice(0,30).reverse()
 $('#data').innerHTML='<p><a href="/versions#models">AI 모델 6종 비교 →</a></p><p><a href="/versions#current">Android 실기기 촬영 비교 →</a></p><p><a href="/versions#experiment">동일 사진 20장으로 비교한 AI 처리 시간 보기 →</a></p><div class="grid">'+tile('확인한 제출',s.n+'건','채점 '+s.graded+'건')+tile('정답률',num(s.accuracy,'%',1),'채점된 답만 집계')+tile('전체 중앙값',ms(s.total),'촬영 + AI')+tile('촬영 중앙값',ms(s.capture),'이미지 준비')+tile('AI 중앙값',ms(s.ai),official?'서버 모델 호출':'마지막 요청 왕복')+tile('접수 시간 중앙값',num(s.elapsed,'초'),'문제 시작 → 접수')+tile('3초 이내 정답',rows.filter(x=>x.correct&&Number.isFinite(x.elapsed)&&x.elapsed<=3).length+'건','채점 '+s.graded+'건 중')+'</div>'+
 (rows.some(r=>r.attempts>0)?'<section><h2>재시도와 접수 시간</h2>'+table(['시도','제출','접수 중앙값','전체','촬영 준비','마지막 AI 요청 중앙값','정답률'],[true,false].map(first=>{
  const a=summary(rows.filter(r=>first?r.attempts===1:r.attempts>1))
  return [first?'한 번에 제출':'두 번 이상',a.n,num(a.elapsed,'초'),ms(a.total),ms(a.capture),ms(a.ai),num(a.accuracy,'%',1)]
 }))+'<p>시도 횟수가 남은 제출만 비교합니다. 문제 난이도와 촬영 환경도 시간에 영향을 줍니다.</p></section>':'')+
 (s.n?'<section><h2>최근 접수 시간</h2><div id="bars">'+latest.map(r=>'<i title="'+format(r.at)+' · '+r.elapsed+'초" style="height:'+Math.max(3,100*r.elapsed/Math.max(1,...latest.map(a=>a.elapsed)))+'%;background:'+(r.correct==null?'#82939e':r.correct?'#84efc1':'#ffaf93')+'"></i>').join('')+'</div><p>시각 미상은 순서 미확인 · 초록 정답 / 주황 오답 / 회색 채점 미확인</p></section>':'<section><h2>아직 확인된 제출이 없습니다</h2>첫 제출이 기록되면 이곳에 시간과 정답률이 표시됩니다.</section>')+
 '<section><h2>버전별 성적</h2>'+table(['소스','건수','정답률','접수','전체','촬영 준비','AI','제출 전 확인'],vs.map(v=>{const a=summary(rows.filter(r=>r.version===v));return [v,a.n,num(a.accuracy,'%',1),num(a.elapsed,'초'),...[a.total,a.capture,a.ai,a.check].map(ms)]}))+
 '<p>전체는 각 기록의 촬영 준비와 AI 시간을 더한 값입니다. 버전별 시간은 중앙값입니다. 측정하지 못한 값은 — 로 표시합니다. '+(official?'공식 AI는 서버에서 측정해 휴대폰 업로드는 빠집니다. 앱의 AI는 통신까지 포함합니다. 1.0.5부터 촬영 시간을 수집합니다.':'로컬 AI 시간은 마지막 요청 왕복, 촬영 준비에는 재시도 대기가 포함됩니다.')+'</p></section><section id="compare"></section>'+
 '<section><h2>제출 기록</h2>'+table(['시각 (KST)','문제','결과','접수','점수','시도','전체','촬영','AI','모델','소스'],rows.map(r=>[format(r.at),r.no,r.correct==null?'미확인':r.correct?'<b>정답</b>':'<span class="bad">오답</span>',num(r.elapsed,'초'),r.points??'—',r.attempts??'—',ms(totalMs(r.capture,r.ai)),ms(r.capture),ms(r.ai),r.model,r.version]))+'</section>'
 const ids=vs.filter(v=>v!=='미확인')
 const options=ids.map(v=>'<option>'+v+'</option>').join('')
 $('#compare').innerHTML='<h2>같은 문제로 전후 비교</h2>'+(ids.length<2?'<p>같은 문제를 서로 다른 두 소스 버전에서 풀면 비교를 시작합니다. 버전 미확인 기록은 제외합니다.</p>':'<select id="from">'+options+'</select> → <select id="to">'+options+'</select><div id="delta"></div>')
 if(ids.length>=2){
  $('#from').selectedIndex=1
  const compare=()=>{
   const f=$('#from').value,t=$('#to').value,d=paired(rows,f,t)
   $('#delta').innerHTML=f===t||!d.n?'<p>비교 가능한 공통 채점 문제가 없습니다.</p>':'<div class="grid">'+tile('공통 문제',d.n+'개')+tile('접수 시간 변화',signed(d.elapsed,'초'))+tile('정답률 변화',signed(d.accuracy,'%p'))+tile('전체 변화',signed(d.total,' ms'))+tile('AI 변화',signed(d.ai,' ms'))+'</div><p>촬영 준비 '+signed(d.capture,' ms')+' · 제출 전 확인 '+signed(d.check,' ms')+'</p><p>각 문제별 시간 중앙값 차이의 중앙값과 정답률 차이의 평균입니다. 음수 시간은 단축, 양수 정답률은 개선입니다.</p>'+[f,t].map(v=>'<p>'+v+' · '+(history.find(h=>h.id.startsWith(v))?.change||'변경 설명 미등록')+'</p>').join('')
  }
  $('#from').onchange=$('#to').onchange=compare;compare()
 }
}
if(route==='versions'){versions();modelReport();deviceReport();experiment()}
else{
 $('#body').innerHTML='<h1>'+(official?'공식 서버':'로컬 연습')+' 리포트</h1><p>'+(official?'공식 서버에서 확인한 그루 10 기록입니다. 공개 시점에 수집하지 못한 결과는 누락될 수 있습니다. 소스는 AI 서버 버전이며 앱 버전은 미수집입니다.':'PC 출제실에 제출된 그루 10의 기록입니다. 소스는 로컬 서버 버전입니다.')+'</p><div class="line"><small id="updated"></small>'+(official?'<select id="mode"><option value="">전체</option><option value="practice">공식 연습</option><option value="contest">실전</option></select>':'')+'</div><div id="data"></div>'
 async function load(){
  try{const r=await fetch('/api/report?source='+(official?'official':'local'));if(!r.ok)throw Error()
   const next=await r.json()
   if(!$('#data').innerHTML||JSON.stringify(all)!==JSON.stringify(next)){all=next;render()}
   $('#updated').textContent=format(Date.now())+' 조회 · 30초마다 갱신'
  }catch{$('#updated').textContent='기록을 불러오지 못했습니다. 다시 연결하는 중입니다.'}
 }
 if(official)$('#mode').onchange=render
 load();setInterval(load,30000)
}
