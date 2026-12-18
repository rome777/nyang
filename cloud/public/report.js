import {median,totalMs,summary,latestVersion,sets,judge} from './stats.mjs'
import {hstack,vstack,scatter,legend,enableTips,cells,meter,bins,minibar,line} from './charts.js'
const $=s=>document.querySelector(s)
const route=location.pathname.slice(1)||'local'
const official=route==='official'
for(const a of document.links)a.classList.toggle('on',a.pathname==='/'+route)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=(x,unit='',d=2)=>Number.isFinite(x)?x.toFixed(d)+unit:'—'
const ms=n=>Number.isFinite(n)?Math.round(n).toLocaleString('ko-KR')+' ms':'—'
const sec=n=>Number.isFinite(n)?n.toFixed(2)+'초':'—'
const tile=(label,v,note='')=>'<div class="tile"><small>'+label+'</small><span>'+v+'</span><small>'+note+'</small></div>'
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const format=t=>!t?'시각 미상':new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const width=el=>Math.max(340,Math.min(820,(el?.clientWidth||700)-4))
const PARTS=['촬영','AI 풀이','감지·제출 등']
const COLORS=legend([['s1','촬영'],['s2','AI 풀이'],['s3','감지·제출 등']])
enableTips()

// 같은 기록의 접수 시간에서 촬영과 AI를 뺀 나머지 = 문제 감지, 업로드, 제출 확인
const split=r=>{
 const all=Number.isFinite(r.elapsed)?r.elapsed*1000:null
 const rest=all==null?null:Math.max(0,all-(r.capture||0)-(r.ai||0))
 return [r.capture,r.ai,rest]
}

/* ───── 로컬 · 공식 리포트 ───── */
let all=[],picked=null,history=[],showAll=false
const vinfo=v=>history.find(h=>v&&h.id.startsWith(String(v).slice(0,7)))
const stamp=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
// 해시 대신 "12. 17. 15:10 버전 (앱 1.0.5)"처럼 커밋 시각과 앱 버전으로 부른다
const vshort=v=>{const h=vinfo(v);return h?stamp(h.at):v==='미확인'?'버전 미확인':'커밋 '+String(v).slice(0,7)}
const vname=v=>{const h=vinfo(v);return h?stamp(h.at)+' 버전'+(h.app?' (앱 '+h.app+')':''):vshort(v)}
const change=v=>vinfo(v)?.name||''
const cellOf=r=>({cls:r.correct===false?'s2':r.correct==null?'s4':r.elapsed<=3?'s1':'s3',text:r.correct===false?'✕':String(r.no),
 tip:[r.no+'번 · '+(r.correct==null?'채점 미확인':r.correct?'정답':'오답'),['접수',sec(r.elapsed)],['촬영',ms(r.capture)],['AI',ms(r.ai)],['점수',r.points==null?'—':r.points+'점']]})
const CELLS=legend([['s1','3초 안에 정답'],['s3','3초 넘어 정답'],['s2','오답']])
const setRow=s=>'<div class="setrow"><div><b>'+(s.start?format(s.start):'시각 미상')+'</b><small>'+(s.ok?s.rows.filter(r=>r.correct).length+'/'+s.rows.length+' 정답':esc(s.reasons.join(' · ')))+'</small></div>'+cells(s.rows.map(cellOf))+'</div>'
function versionsOf(rows,groups){
 const m=new Map()
 for(const r of rows){const k=r.version||'미확인';const v=m.get(k)||{id:k,n:0,at:vinfo(k)?.at||0};v.n++;v.at=Math.max(v.at,r.at||0);m.set(k,v)}
 for(const v of m.values())v.ok=groups.filter(s=>s.version===v.id&&s.ok).length
 return [...m.values()].sort((a,b)=>b.at-a.at)
}
// 비교 문구: 좋아졌으면 ▲, 나빠졌으면 ▼
const trend=(now,before,lowerBetter,diffText,beforeText)=>{
 if(!Number.isFinite(now)||!Number.isFinite(before))return '<small class="cmp">직전 버전 기록 없음</small>'
 const d=now-before
 if(Math.abs(d)<1e-9)return '<small class="cmp">직전과 같음 · '+beforeText+'</small>'
 const good=lowerBetter?d<0:d>0
 return '<small class="cmp"><em class="'+(good?'up':'down')+'">'+(good?'▲ ':'▼ ')+diffText(Math.abs(d))+'</em> 직전 '+beforeText+'</small>'
}
function render(){
 const pool=all.filter(r=>!official||!$('#mode').value||r.mode===$('#mode').value)
 const groups=judge(sets(pool),pool)
 const vs=versionsOf(pool,groups)
 const latest=latestVersion(pool)
 if(!picked||(picked!=='all'&&!vs.some(v=>v.id===picked)))picked=latest||'all'
 $('#ver').innerHTML=vs.map(v=>'<option value="'+esc(v.id)+'">'+esc(vname(v.id))+(v.id===latest?' · 최신':'')+' · 제대로 푼 세트 '+v.ok+'개</option>').join('')+'<option value="all">모든 버전</option>'
 $('#ver').value=picked
 const mine=groups.filter(s=>picked==='all'||s.version===picked)
 const used=mine.filter(s=>s.ok||showAll),skipped=mine.filter(s=>!s.ok)
 const rows=used.flatMap(s=>s.rows)
 const about='<p class="about">'+(picked==='all'?'모든 버전':'<b>'+esc(vname(picked))+'</b> · '+esc(change(picked)))+'</p>'
 const skippedHtml=skipped.length?'<section><h2>집계에서 뺀 세트 '+skipped.length+'개</h2><p>1번부터 마지막 문제까지 빠짐없이 내고 80% 이상 맞힌 세트만 집계합니다.</p>'+CELLS+skipped.map(setRow).join('')+'</section>':''
 if(!rows.length){
  $('#data').innerHTML=about+'<section class="empty"><h2>이 버전에는 끝까지 제대로 푼 세트가 아직 없습니다</h2><p>'+(mine.length?'아래 세트는 문제가 빠졌거나 정답이 너무 적어 카메라가 화면을 제대로 보지 못한 것으로 보고 뺐습니다.':'아직 기록이 없습니다.')+'</p></section>'+skippedHtml
  return
 }
 // 직전 버전 = 제대로 푼 세트가 있는 바로 앞 버전
 const order=vs.filter(v=>v.ok&&v.id!=='미확인').reverse()
 const at=order.findIndex(v=>v.id===picked)
 const prev=at>0?order[at-1].id:null
 const prow=prev?groups.filter(s=>s.version===prev&&s.ok).flatMap(s=>s.rows):[]
 const s=summary(rows),p=summary(prow)
 const n=rows.length,fast=rows.filter(r=>r.elapsed<=3).length,right=rows.filter(r=>r.correct).length
 const pn=prow.length,pfast=prow.filter(r=>r.elapsed<=3).length,pright=prow.filter(r=>r.correct).length
 const target=Math.ceil(n*.9),pct=(a,b)=>b?100*a/b:NaN
 const kpi=(label,big,chart,cmp)=>'<div class="kpi"><small>'+label+'</small><span>'+big+'</span><div class="mini" data-mini="'+chart+'"></div>'+cmp+'</div>'
 let html=about+
  (prev?'<p class="vs">비교 기준: 직전 버전 <b>'+esc(vname(prev))+'</b></p>':'')+
  '<div class="kpis">'+
  kpi('접수 시간 (중앙값)',sec(s.elapsed),'elapsed',trend(s.elapsed,p.elapsed,true,d=>d.toFixed(2)+'초 빨라짐',sec(p.elapsed)).replace('빨라짐</em>',s.elapsed>p.elapsed?'느려짐</em>':'빨라짐</em>'))+
  kpi('3초 안에 접수',fast+'<small> / '+n+'</small>','fast',trend(pct(fast,n),pct(pfast,pn),false,d=>Math.round(d)+'%p',pfast+'/'+pn))+
  kpi('정답',right+'<small> / '+n+'</small>','right',trend(pct(right,n),pct(pright,pn),false,d=>Math.round(d)+'%p',pright+'/'+pn))+
  kpi('촬영 + AI (중앙값)',ms(s.total),'total',trend(s.total,p.total,true,d=>Math.round(d).toLocaleString('ko-KR')+' ms 줄어듦',ms(p.total)).replace('줄어듦</em>',s.total>p.total?'늘어남</em>':'줄어듦</em>'))+
  '</div>'+
  '<section><h2>세트별 결과</h2><p>칸 하나가 한 문제입니다. 칸에 마우스를 올리면 시간과 점수가 나옵니다.</p>'+CELLS+used.map(setRow).join('')+'</section>'
 const last=used[0].start==null?used.at(-1):used.reduce((a,b)=>(b.start||0)>(a.start||0)?b:a)
 html+='<section><h2>문제마다 시간이 어디에 쓰였나</h2><p>'+(used.length>1?'가장 최근 세트 기준입니다. ':'')+'점선이 목표인 3초입니다.</p>'+COLORS+'<div class="chart" data-chart="questions"></div></section>'
 if(order.length>=2)html+='<section><h2>버전마다 얼마나 나아졌나</h2><p>제대로 푼 세트만 비교합니다.</p><div class="two"><div><h3>접수 시간 중앙값</h3><div class="chart" data-chart="trend-elapsed"></div></div><div><h3>3초 안에 접수한 비율</h3><div class="chart" data-chart="trend-fast"></div></div></div></section>'
 html+=skippedHtml
 html+='<section><details><summary>제출 기록 '+rows.length+'건 표로 보기</summary>'+table(['시각 (KST)','문제','결과','접수','점수','촬영','AI','버전'],rows.map(r=>[format(r.at),r.no,r.correct==null?'미확인':r.correct?'<b>정답</b>':'<span class="bad">오답</span>',sec(r.elapsed),r.points??'—',ms(r.capture),ms(r.ai),esc(vshort(r.version))]))+'</details><p class="note">'+(official?'공식 기록의 AI 시간은 서버에서 잰 값이라 휴대폰 업로드는 "감지·제출 등"에 들어갑니다.':'AI 시간은 마지막 요청의 왕복이고, 재촬영 대기는 "감지·제출 등"에 들어갑니다.')+' 버전 이름은 기록 당시 서버 코드의 커밋 시각입니다.</p></section>'
 $('#data').innerHTML=html
 // 작은 그래프
 const mw=el=>Math.max(160,Math.min(300,el.clientWidth||240))
 const m=k=>$('[data-mini='+k+']')
 m('elapsed').innerHTML=bins(rows.map(r=>r.elapsed),{width:mw(m('elapsed'))})
 m('fast').innerHTML=meter(fast,n,{width:mw(m('fast')),target,targetLabel:'목표 '+target})
 m('right').innerHTML=meter(right,n,{width:mw(m('right')),cls:'s1'})
 m('total').innerHTML=minibar([s.capture,s.ai],{width:mw(m('total')),names:['촬영','AI 풀이'],max:Math.max(s.total||0,p.total||0)})+'<small class="parts">촬영 '+ms(s.capture)+' · AI '+ms(s.ai)+'</small>'
 const q=$('[data-chart=questions]')
 q.innerHTML=vstack(last.rows.map(r=>({label:String(r.no),parts:split(r),mark:r.correct===false?'✕':'',
  tip:[r.no+'번 · '+(r.correct==null?'채점 미확인':r.correct?'정답':'오답'),['접수',sec(r.elapsed)],...split(r).map((v,k)=>[PARTS[k],ms(v)])]})),{width:width(q),unit:'초',names:PARTS,ref:3000,refLabel:'목표 3초'})
 const te=$('[data-chart=trend-elapsed]'),tf=$('[data-chart=trend-fast]')
 if(te){
  const pts=order.map(v=>{const a=groups.filter(g=>g.version===v.id&&g.ok).flatMap(g=>g.rows);return {v,a,x:summary(a)}})
  te.innerHTML=line(pts.map(({v,x,a})=>({label:vshort(v.id),y:x.elapsed,tip:[vname(v.id),['접수 중앙값',sec(x.elapsed)],['문제',a.length+'개']]})),{width:Math.min(420,te.clientWidth||400),ref:3,refLabel:'목표 3초',fmtv:v=>v.toFixed(2)+'초'})
  tf.innerHTML=line(pts.map(({v,a})=>{const f=a.filter(r=>r.elapsed<=3).length;return {label:vshort(v.id),y:100*f/a.length,tip:[vname(v.id),['3초 안에',f+'/'+a.length]]}}),{width:Math.min(420,tf.clientWidth||400),yMax:100,ref:90,refLabel:'목표 90%',fmtv:v=>Math.round(v)+'%'})
 }
}
async function live(){
 $('#body').innerHTML='<h1>'+(official?'공식 서버':'로컬 연습')+' 리포트</h1><p>'+(official?'공식 대회 서버에서 확인한 그루 10의 기록입니다.':'PC 출제실에서 그루 10이 제출한 기록입니다.')+' 최신 버전에서 끝까지 제대로 푼 세트만 보여 줍니다.</p>'+
  '<div class="filters"><select id="ver" aria-label="버전"></select>'+(official?'<select id="mode" aria-label="모드"><option value="">연습 + 실전</option><option value="practice">공식 연습</option><option value="contest">실전</option></select>':'')+'<label class="check"><input type="checkbox" id="showall"> 뺀 세트도 집계</label><small id="updated"></small></div><div id="data"></div>'
 $('#ver').onchange=e=>{picked=e.target.value;render()}
 $('#showall').onchange=e=>{showAll=e.target.checked;render()}
 if(official)$('#mode').onchange=()=>{picked=null;render()}
 history=await fetch('/versions.json').then(r=>r.json()).catch(()=>[])
 async function load(){
  try{const r=await fetch('/api/report?source='+(official?'official':'local'));if(!r.ok)throw Error()
   const next=await r.json()
   if(JSON.stringify(all)!==JSON.stringify(next)){
    const followLatest=!picked||picked===latestVersion(all)
    all=next
    if(followLatest)picked=null
    render()
   }
   $('#updated').textContent=format(Date.now())+' 확인 · 30초마다 갱신'
  }catch{$('#updated').textContent='기록을 불러오지 못했습니다. 다시 연결하는 중입니다.'}
 }
 await load();setInterval(load,30000)
 let t;addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(()=>all.length&&render(),200)})
}

/* ───── 실험 기록 ───── */
const bench=[
 ['GPT-4.1 mini · PC',[1945,827,645,738,691],[1,1,0,1,1]],
 ['GPT-4.1 · PC',[2570,634,794,781,589],[1,1,0,0,1]],
 ['GPT-4.1 mini · Vercel',[2125,1334,964,1244,1291],[1,1,0,0,1]]]
const cost={'gpt-4.1-mini low':[.4,1.6],'gpt-4.1-mini':[.4,1.6],'gpt-6-luna':[.1,.5],'gpt-5.6-luna':[.2,1.2]}
function modelTable(data,shots=[]){
 const keys=Object.keys(data[0].models)
 return table(['모델','정답','판독','AI 중앙값','AI 90백분위','재요청','1,000건 추정'],keys.map(key=>{
  const a=data.map(r=>r.models[key]),t=a.map(x=>x.ms).sort((x,y)=>x-y),rate=cost[key]
  const price=rate&&a.every(x=>Number.isFinite(x.input))?'$'+(a.reduce((s,r)=>s+r.input*rate[0]+r.output*rate[1],0)/20000).toFixed(3):'—'
  return [key,a.filter(x=>x.correct).length+'/20',a.filter(x=>x.read).length+'/20',ms(median(t)),ms(t[17]),a.filter(x=>x.retry).length+'회',price]
 }).sort((x,y)=>parseInt(y[1])-parseInt(x[1])))
}
async function experiments(){
 const [models,device,compare,pilot]=await Promise.all(['/models.json','/device.json','/compare.json','/pilot.json'].map(u=>fetch(u).then(r=>r.json())))
 history=await fetch('/versions.json').then(r=>r.json())
 const old=device.rows.filter(x=>x.method==='original'),pre=device.rows.filter(x=>x.method!=='original')
 const c103=models.captures.filter(x=>x.old),c104=models.captures.filter(x=>!x.old)
 const med=(a,k)=>median(a.map(x=>x[k]))
 const phone=Object.keys(models.phone[0].models).map(k=>{const a=models.phone.map(r=>r.models[k]);return {label:k,x:median(a.map(x=>x.ms)),y:a.filter(x=>x.correct).length,pick:k==='gpt-4.1-mini'}})
 const best=phone.find(p=>p.pick)
 $('#body').innerHTML='<h1>실험 기록</h1><a href="/quest08.html">Main Quest 08 · 같은 사진에 두 번째 요청이 필요할까? →</a><p>갤럭시 S21 실기기와 PC에서 같은 20문제로 비교한 결과입니다. 막대와 점에 마우스를 올리면 정확한 값이 나옵니다.</p>'+
  '<div class="hero"><div><small>촬영 시간 (중앙값)</small><span>'+Math.round(med(old,'ms')).toLocaleString('ko-KR')+' → '+Math.round(med(pre,'ms'))+'</span><small>단위 ms · 사진 저장 → 미리보기 촬영</small></div><div class="grid">'+
  tile('첫 사진 정답',pre.filter(x=>x.correct).length+' / 20','개선한 촬영 방식')+tile('촬영 + AI',ms(median(pre.map(r=>totalMs(r.ms,r.ai)))),'이전 '+ms(median(old.map(r=>totalMs(r.ms,r.ai)))))+tile('선택한 모델',esc(best.label),best.y+'/20 정답 · '+ms(best.x))+tile('AI 응답',ms(median(compare.map(x=>x.after.ms))),'짧은 출력 형식 적용 후')+'</div></div>'+
  '<section><h2>① 사진을 저장하지 않고 미리보기에서 바로 찍기</h2><p>이전에는 사진을 파일로 저장한 뒤 잘라서 다시 압축했습니다. 지금은 카메라 미리보기 두 장 중 더 선명한 쪽을 메모리에서 바로 JPEG로 만듭니다. 위 두 줄과 아래 두 줄은 따로 측정했습니다.</p>'+legend([['s1','촬영'],['s2','AI 풀이']])+'<div class="chart" data-chart="capture"></div></section>'+
  '<section><h2>② 빠르면서 정확한 모델 고르기</h2><p>휴대폰으로 찍은 같은 사진 20장을 모델 7종에 보냈습니다. 왼쪽 위에 있을수록 빠르고 정확합니다.</p><div class="chart" data-chart="models"></div><details><summary>모델별 표 보기</summary>'+modelTable(models.phone)+'<p class="note">1,000건 추정액은 성공한 응답의 토큰에 캐시 할인 전 표준 단가를 적용했습니다. GPT-5·6 계열은 추론 강도 none, 나머지는 온도 0입니다. low는 같은 모델에 저해상도 사진을 보낸 경우입니다.</p></details></section>'+
  '<section><h2>③ AI에게 "번호:답"만 말하게 하기</h2><p>같은 사진 20장에서 응답 형식을 줄이고, 2.6초 안에 답이 없으면 같은 사진으로 한 번만 다시 묻게 했습니다.</p><div class="chart" data-chart="prompt"></div></section>'+
  '<section><h2>Android 앱 버전</h2><ol class="timeline">'+[
   ['1.0.5','촬영과 AI를 합친 전체 시간을 화면에 표시하고, 공식 통계에 촬영 시간을 보냅니다.'],
   ['1.0.4','첫 장의 선명도 계산을 두 번째 프레임 대기와 겹쳤고, 문제 전환 직후 상태 확인 간격을 320ms에서 160ms로 줄였습니다.'],
   ['1.0.3','카메라 모듈을 직접 컴파일해 미리보기 촬영을 넣었습니다. 판독에 실패하면 원본 사진으로 다시 찍습니다.'],
   ['1.0.2','새 촬영 코드가 빌드에서 빠져 이전 방식으로 동작했습니다. 비교에서 제외했습니다.'],
   ['1.0.1','세로 화면, 4:3 촬영, 구간 시간 표시를 넣었습니다.'],
   ['1.0.0','그루 10 고정, 기기 보안 저장소, 클라우드 AI 풀이로 시작했습니다.']].map(([v,t])=>'<li><b>'+v+'</b><p>'+t+'</p></li>').join('')+'</ol></section>'+
  '<section><h2>더 자세한 기록</h2>'+
  '<details><summary>PC 생성 이미지 · 모델 비교 (흐림과 기울기 적용)</summary>'+modelTable(models.synthetic)+'</details>'+
  '<details><summary>PC 생성 이미지 · 저가 모델 비교</summary>'+modelTable(models.luna)+'</details>'+
  '<details><summary>PC 생성 이미지 · 고해상도와 저해상도</summary>'+modelTable(models.detail)+'</details>'+
  '<details><summary>실기기 20문제별 촬영 · AI 시간</summary>'+table(['문항','1.0.1 사진 저장','1.0.3 미리보기','1.0.3 (2차)','1.0.4'],Array.from({length:20},(_,i)=>[i+1,...[old,pre,c103,c104].map(a=>{const r=a.find(x=>x.n===i+1);return r?'촬영 '+ms(r.ms)+' · AI '+ms(r.ai)+(r.correct?'':' · <span class="bad">오답</span>'):'—'})]))+'</details>'+
  '<details><summary>응답 형식 비교 · 문항별</summary>'+table(['문항','기존','개선','예비 기존','예비 개선'],compare.map((x,i)=>[x.n,...[x.before,x.after,pilot[i].before,pilot[i].after].map(y=>ms(y.ms)+(y.correct?'':' · 실패')+(y.retried?' (재요청)':''))]))+'</details>'+
  '<details><summary>초기 측정 · 예시 5문제</summary>'+table(['모델 · 경로','정답','중앙값','문제별 (ms)'],bench.map(([n,t,c])=>[n,c.reduce((a,b)=>a+b)+'/5',ms(median(t)),t.join(' · ')]))+'</details>'+
  '<details><summary>소스 커밋 이력 '+history.length+'개</summary>'+history.map(h=>'<article><small>'+stamp(h.at)+(h.app?' · 앱 '+h.app:'')+'</small><br><b>'+esc(h.name)+'</b> <code>'+esc(h.id.slice(0,7))+'</code><p>'+esc(h.change)+'</p></article>').join('')+'</details></section>'
 const draw=()=>{
  const c=$('[data-chart=capture]')
  c.innerHTML=hstack([
   {label:'1.0.1 사진 저장',parts:[med(old,'ms'),med(old,'ai')],extra:[['정답',old.filter(x=>x.correct).length+'/20']]},
   {label:'1.0.3 미리보기',parts:[med(pre,'ms'),med(pre,'ai')],extra:[['정답',pre.filter(x=>x.correct).length+'/20']]},
   {label:'1.0.3 (2차 측정)',parts:[med(c103,'ms'),med(c103,'ai')],extra:[['정답',c103.filter(x=>x.correct).length+'/20']]},
   {label:'1.0.4 계산 겹치기',parts:[med(c104,'ms'),med(c104,'ai')],extra:[['정답',c104.filter(x=>x.correct).length+'/20']]}],{width:width(c),names:['촬영','AI 풀이']})
  const m=$('[data-chart=models]');m.innerHTML=scatter(phone,{width:width(m)})
  const p=$('[data-chart=prompt]')
  p.innerHTML=hstack([
   {label:'기존 응답',parts:[median(compare.map(x=>x.before.ms))],extra:[['정답',compare.filter(x=>x.before.correct).length+'/20']]},
   {label:'"번호:답" 형식',parts:[median(compare.map(x=>x.after.ms))],extra:[['정답',compare.filter(x=>x.after.correct).length+'/20']]}],{width:width(p),names:['AI 풀이'],classes:['s2']})
 }
 draw()
 let t;addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(draw,200)})
 if(location.hash)$(location.hash)?.scrollIntoView()
}

if(route==='versions')experiments()
else live()
