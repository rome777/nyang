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
 const {phase,no,left,rows,participants=[],connected=participants}=q,live=phase==='live',idle=phase==='idle',done=phase==='done'
 const id=q.round+phase+rows.length+participants.join(',')+'|'+connected.join(',')+(idle?bank:'')
 if(marker!==id){
  marker=id
  const lines=bank.trim().split(/\r?\n/)
  const first=lines[0].split('|')
  const title=idle?first[0]:q.title
  txt('#label',idle?'시작 대기 · '+lines.length+'문제':'문제 '+no+' / '+q.count+(done?' · 종료':''))
  txt('h1',title)
  $('h1').style.fontSize=title.length>56?'2.25cqw':title.length>35?'2.75cqw':'3.25cqw'
  $('#options').replaceChildren(...(idle?first.slice(1,5):q.options).map((v,i)=>{
   const d=el('div',v,done?(q.answer===i+1?'yes':'dim'):'')
   if(v.length>19)d.style.fontSize='2.05cqw'
   d.prepend(el('i',i+1));return d
  }))
  txt('#count','접속 '+connected.length+'명')
  $('#seats').replaceChildren(...Array.from({length:20},(_,i)=>{
   const r=rows.find(x=>x.seat===i+1)
   const d=el('div','그루'+String(i+1).padStart(2,'0'),!r?(participants.includes(i+1)?'present':connected.includes(i+1)?'waiting':''):live?'sent':r.correct?'yes':'no')
   if(r)d.append(el('strong',r.choice),el('small',r.elapsed+'초'))
   if(connected.includes(i+1)&&(!r||done)){
    const badge=el('small',participants.includes(i+1)?'인식 중':'접속 중','badge')
    if(r)d.firstChild.replaceWith(badge)
    else d.append(badge)
    if(r)badge.textContent='그루'+String(i+1).padStart(2,'0')+' · '+badge.textContent
   }
   return d
  }))
  $('#edit').hidden=$('#seconds').hidden=live
  $('#end').hidden=!live
  txt('#action',live?'다음 문제':done?'다시 시작':'연습 시작')
 }
 const prev=q.past.at(-1)
 txt('#note',prev?'직전 '+prev.no+'번 정답  '+prev.answer+'번 · '+prev.rows.filter(r=>r.correct).length+'/'+prev.rows.length+'명 정답':live?'전원 제출 시 바로 다음 문제로 넘어갑니다.':'휴대폰에서 자동 인식을 먼저 시작하세요.')
 txt('#clock',idle?$('#seconds').value:Math.ceil(left/1000))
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
 try{const q=await api('/control',{action,expected:quiz.phase,expectedRound:quiz.round,text:bank,seconds:+$('#seconds').value});busy=false;draw(q)}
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
 const rows=quiz.past.flatMap(p=>p.rows.map(r=>[p.no,r.seat,r.choice,p.answer,r.elapsed+'초',r.points,r.timing?[r.timing.capture,r.timing.ai,r.timing.check].join(' / ')+' · '+r.timing.attempts+'회':'–']))
 const correct=rows.filter(r=>r[2]===r[3]).length
 txt('#summary',quiz.past.length+'문제 · 제출 '+rows.length+'건 · 정답 '+correct+'건 · 제출 기준 정답률 '+(rows.length?Math.round(correct/rows.length*100):0)+'%')
 $('tbody').replaceChildren(...rows.map(row=>{const tr=el('tr','');for(const v of row)tr.append(el('td',v));return tr}))
 $('#results').showModal()
}
$('#close').onclick=()=>$('#results').close()
original=(await api('/sample')).text
bank ||= original
await refresh()
setInterval(refresh,70)
