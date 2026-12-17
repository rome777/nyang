const $=q=>document.querySelector(q)
const txt=(q,v)=>$(q).textContent=v
const el=(tag,v,cls='')=>{const e=document.createElement(tag);e.textContent=v;e.className=cls;return e}
let quiz,bank=localStorage.bank,original,busy=false,revision=0,marker=''
async function api(path,data){
 const r=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 const j=await r.json()
 if(!r.ok)throw Error(j.message||'서버 연결 확인')
 return j
}
function draw(q){
 quiz=q
 const {phase,no,left,duration,rows}=q,live=phase==='live',wait=phase==='reveal',idle=!live&&!wait
 const id=q.round+phase+rows.length+(idle?bank:'')
 if(marker!==id){
  marker=id
  const lines=bank.trim().split(/\r?\n/)
  const first=lines[0].split('|')
  const title=idle?first[0]:q.title
  txt('#label',idle?(phase==='done'?'연습 종료':'시작 전 미리보기')+'  ·  '+lines.length+'문제':'문제 '+no+' / '+q.count+(wait?'  ·  정답 '+q.answer+'번':''))
  txt('h1',title)
  $('h1').style.fontSize=title.length>56?'3.45cqw':title.length>35?'4cqw':'5cqw'
  $('#options').replaceChildren(...(idle?first.slice(1,5):q.options).map((v,i)=>{
   const d=el('div',v,wait&&q.answer===i+1?'yes':'')
   if(v.length>25)d.style.fontSize='2.4cqw'
   d.prepend(el('i',i+1));return d
  }))
  txt('#count',rows.length+' / 20')
  $('#seats').replaceChildren(...Array.from({length:20},(_,i)=>{
   const r=rows.find(x=>x.seat===i+1)
   const d=el('div',String(i+1).padStart(2,'0'),!r?'':live?'sent':r.correct?'yes':'no')
   if(r)d.append(el('small',r.choice+'번 · '+r.elapsed+'s'))
   return d
  }))
  $('#edit').hidden=$('#seconds').hidden=!idle
  $('#end').hidden=idle
  $('#action').hidden=wait
  txt('#action',idle?(phase==='done'?'다시 시작':'연습 시작'):'정답 공개')
 }
 txt('#note',idle?'휴대폰에서 연습 모드를 켜고 왼쪽 화면을 맞추세요.':live?'첫 답만 인정 · 정답 1,000점부터 초당 약 8점 차감':no===q.count?'잠시 후 종료됩니다.':'잠시 후 다음 문제로 넘어갑니다.')
 txt('#clock',idle?$('#seconds').value+'초':Math.ceil(left/1000)+'초')
 $('progress').value=idle?1:left/(wait?5000:duration*1000)
 $('#action').disabled=busy
}
async function refresh(){
 if(busy)return
 const id=++revision
 try{const q=await api('/state');if(id===revision)draw(q)}
 catch{txt('#note','서버 재연결 중');$('#action').disabled=true}
}
async function control(action){
 if(busy)return
 busy=true;revision++;$('#action').disabled=true
 try{const q=await api('/control',{action,expected:quiz.phase,text:bank,seconds:+$('#seconds').value});busy=false;draw(q)}
 catch(e){busy=false;alert(e.message)}
}
$('#action').onclick=()=>control(quiz.phase==='live'?'reveal':'start')
$('#end').onclick=()=>control('end')
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('#edit').onclick=()=>{$('textarea').value=bank;txt('#err','');$('#editor').showModal()}
$('#cancel').onclick=()=>$('#editor').close()
$('#reset').onclick=()=>$('textarea').value=original
$('#save').onclick=async()=>{
 try{const text=$('textarea').value.trim();await api('/validate',{text});localStorage.bank=bank=text;$('#editor').close();draw(quiz)}
 catch(e){txt('#err',e.message)}
}
$('#stats').onclick=()=>{
 const rows=quiz.past.flatMap(p=>p.rows.map(r=>[p.no,r.seat,r.choice,p.answer,r.elapsed+'초',r.points]))
 const correct=rows.filter(r=>r[2]===r[3]).length
 txt('#summary',quiz.past.length+'문제 · 제출 '+rows.length+'건 · 정답 '+correct+'건 · 제출 기준 정답률 '+(rows.length?Math.round(correct/rows.length*100):0)+'%')
 $('tbody').replaceChildren(...rows.map(row=>{const tr=el('tr','');for(const v of row)tr.append(el('td',v));return tr}))
 $('#results').showModal()
}
$('#close').onclick=()=>$('#results').close()
original=(await api('/sample')).text
bank ||= original
await refresh()
setInterval(refresh,300)
