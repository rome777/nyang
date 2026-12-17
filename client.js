import {fingerprint,scanner,focusScore,distance} from './engine.js'
const $=q=>document.querySelector(q)
const video=$('video'),guide=$('#guide'),dialog=$('dialog')
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
canvas.width=288;canvas.height=216
const shot=document.createElement('canvas')
const state=t=>$('#state').textContent=t
let videoTick,previousShot
let running=false,session,lock,timer,token='',generation=0
let mode='practice',seat=1,pollTimer
for(let i=1;i<=20;i++)$('#seat').add(new Option('자리 '+i,i))
function target(){
 const m=$('#target').value
 $('#credentials').hidden=m!=='contest'
 $('#seat').hidden=m!=='practice'
 $('#notice').textContent={practice:'PC 출제실에만 자동 제출합니다. 문제 시작 전에 폰을 고정하세요.',preview:'예상 답만 표시합니다.',contest:'공식 서버에 첫 답을 자동 제출합니다. 토큰 입력만으로는 출석 표시가 생기지 않습니다.'}[m]
}
$('#target').onchange=target
$('#target').options[2].text='공식 서버 · 그루 10'
$('#target').options[0].text='내 PC 연습'
const localPractice=location.hash!=='#contest'
$('#target').value=localPractice?'practice':'contest'
$('#seat').value='10'
mode=$('#target').value
seat=10
const visitor=crypto.randomUUID()
let registered=0
async function heartbeat(){
 const n=!document.hidden&&$('#target').value==='practice'?Number($('#seat').value):0
 if(!n&&!registered)return
 registered=n
 try{
  const r=await fetch('/presence?id='+visitor+'&seat='+n,{keepalive:!n,signal:AbortSignal.timeout(2000)})
  if(n&&registered===n&&r.ok)$('#notice').textContent='그루 '+String(n).padStart(2,'0')+' · PC 출제실 접속 중. 자동 인식을 시작하면 제출에 참여합니다.'
 }catch{if(n&&registered===n)$('#notice').textContent='PC 출제실 재연결 중'}
}
$('#target').addEventListener('change',heartbeat)
$('#seat').onchange=heartbeat
setInterval(heartbeat,1200)
document.addEventListener('visibilitychange',heartbeat)
heartbeat()
localStorage.removeItem('nyang.token')
localStorage.removeItem('nyang.seat')
target()
async function fixedSeat(){
 const data=await post('/seat',{seat:10})
 $('#token').value=data.token
 token=data.token
}
if(!localPractice)fixedSeat().catch(()=>state('그루 10 연결 확인'))
let attempts=0,events,openedAt,readyAt,aiAt,deadline=Infinity
async function post(path,body,signal){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})
 if(!r.ok&&path!=='/api/answer')throw Error('request')
 return r.json()
}
function status(s,r){
 if(!r)return state(s)
 if(r.preview)return state('예상 답 '+r.choice+'번 · 제출 안 함')
 if(!r.ok){
  state(({already_answered:'이미 제출됨',no_active_question:'다음 문제 대기',time_over:'시간 종료',unknown_token:'자리 토큰 확인'})[r.error]||'접수 미확인')
  return
 }
 navigator.vibrate?.(90)
 $('#hint').textContent='촬영 '+Math.round(readyAt-openedAt)+'ms · AI 왕복 '+Math.round(aiAt-readyAt)+'ms · 확인 및 제출 '+Math.round(performance.now()-aiAt)+'ms'
 state(r.question_no+'번 · '+r.choice+'번 제출 · '+r.elapsed+'초'+(r.mode==='practice'?(r.correct?' · 정답':' · 오답')+' '+r.points+'점':''))
}
function stop(){
 if(running&&mode==='practice')fetch('/signal?leave=1&seat='+seat,{keepalive:true}).catch(()=>{})
 events?.close();events=null;generation++
 video.cancelVideoFrameCallback?.(videoTick);previousShot=null;running=false;session?.stop();session=null;clearTimeout(timer);clearTimeout(pollTimer);lock?.release()
 video.srcObject?.getTracks().forEach(t=>t.stop());video.srcObject=null
 $('#pause').textContent='재개'
 state('일시정지')
}
function tick(id){
 if(!running||generation!==id)return
 if(video.requestVideoFrameCallback)videoTick=video.requestVideoFrameCallback(()=>tick(id))
 else timer=setTimeout(()=>tick(id),35)
 if(!session||video.readyState<2||!video.videoWidth)return
 const v=video.getBoundingClientRect(),g=guide.getBoundingClientRect()
 const scale=Math.max(v.width/video.videoWidth,v.height/video.videoHeight)
 const w=g.width/scale,h=g.height/scale
 const src=[video,(video.videoWidth-w)/2,(video.videoHeight-h)/2,w,h]
 ctx.drawImage(...src,0,0,288,192)
 const pixels=ctx.getImageData(0,0,288,192)
 const fp=fingerprint(pixels)
 const score=fp?focusScore(pixels):0
 const draw=()=>{
  const width=Math.min(1408,Math.floor(w/4)*4)
  if(shot.width!==width){shot.width=width;shot.height=width*3/4}
  shot.getContext('2d').drawImage(...src,0,0,width,width*3/4)
 }
 const last=previousShot
 previousShot=null
 let used=false
 session.frame(fp,()=>{
  used=true
  if(!(last?.session===session&&last.score>score&&distance(last.fp,fp)<.10&&performance.now()-last.at<90))draw()
  return shot.toDataURL('image/jpeg',.84).split(',')[1]
 })
 if(!used&&fp&&session.waiting()){
  draw()
  previousShot={session,score,fp,at:performance.now()}
 }

}
async function begin(){
 stop()
 const id=generation
 state('카메라 준비 중')
 $('#mode').textContent=mode==='practice'?'연습 · '+seat+'번':token?'실전 자동 제출':'풀이 전용'
 try{
  if(!(await (await fetch('/health')).json()).ready)throw Error('key')
  if(id!==generation)return
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})
  if(id!==generation){stream.getTracks().forEach(t=>t.stop());return}
  video.srcObject=stream
  await video.play()
  if(id!==generation)return
  function prepare(round,no){
  const slot=mode==='practice'?'practice'+seat:token?'lastSubmission':'lastPreview'
  const history=JSON.parse(sessionStorage.getItem(slot)||'{}')
  if(round&&history.round!==round){delete history.fp;delete history.key;history.round=round}
  session=scanner({status,history,solve:async(capture,signal)=>{
    const image=capture()
    readyAt=performance.now()
    attempts++
    const result=await post('/solve',{image,localSeat:mode==='practice'?seat:undefined},signal)
    aiAt=performance.now()
    if((mode==='practice'||(mode==='contest'&&result.number>0))&&result.number!==Number(no))return null
    if(performance.now()>=deadline-300)return null
    return result
   },
   send:choice=>{
    if(performance.now()>=deadline-250)return {ok:false,error:'time_over'}
    sessionStorage.setItem(slot,JSON.stringify(history))
    if(mode==='practice')return post('/api/answer',{round,timing:{attempts,capture:Math.round(readyAt-openedAt),ai:Math.round(aiAt-readyAt),check:Math.round(performance.now()-aiAt)},token:'LOCAL0'+String(seat).padStart(2,'0'),choice},AbortSignal.timeout(4000))
    return token?post('/answer',{mode,token,choice},AbortSignal.timeout(4000)):Promise.resolve({preview:true,choice})
   }})
  }
  let last='',version=0
  function apply(q){
   if(id!==generation)return
   const official=mode==='contest'
   if(official)$('#mode').textContent='그루 10 · '+(q.mode==='practice'?'연습':'대회')
   deadline=Number.isFinite(q.left)?performance.now()+q.left:Infinity
   const key=q.round+q.phase
   if(last===key)return
   session?.stop();session=null;last=key
   if(q.phase==='live'&&!q.seats.includes(official?10:seat)){
    attempts=0;openedAt=performance.now()
    state(q.no+'번 인식 중');prepare(q.round,q.no)
   }else state(({live:'이미 제출됨',idle:'문제 시작 대기',done:'종료',reveal:'정답 공개 · 다음 문제 대기'})[q.phase])
  }
  async function sync(){
   if(id!==generation)return
   clearTimeout(pollTimer)
   const v=++version
   try{
    const r=await fetch(mode==='contest'?'/official-status':'/signal?seat='+seat,{signal:AbortSignal.timeout(3500)})
    if(!r.ok)throw Error('offline')
    const q=await r.json()
    if(id!==generation||v!==version)return
    apply(q)
   }catch{if(id===generation&&v===version){session?.stop();session=null;last='';state('재연결 중')}}
   if(id===generation&&v===version)pollTimer=setTimeout(sync,mode==='contest'?(events?.readyState===1?6000:850):90)
  }
  deadline=Infinity
  if(mode==='contest'&&window.EventSource){
   events=new EventSource('/events')
   events.onmessage=e=>{
    if(id!==generation)return
    const q=JSON.parse(e.data)
    if(!q){sync();return}
    version++;clearTimeout(pollTimer);apply(q);pollTimer=setTimeout(sync,6000)
   }
   events.onerror=()=>{if(id===generation){clearTimeout(pollTimer);pollTimer=setTimeout(sync,250)}}
  }
  running=true
  $('#pause').textContent='일시정지'
  state('새 문제 대기')
  if(mode!=='preview')sync()
  else prepare()
  tick(id)
  try{const lease=await navigator.wakeLock.request('screen');if(id===generation)lock=lease;else lease.release()}catch{}
 }catch(e){if(id===generation){stop();state(e.message==='key'?'PC의 API 키 확인':'카메라 권한과 USB 연결 확인')}}
}
let configured=false
$('#pause').onclick=()=>running?stop():configured?begin():dialog.showModal()
$('#settings').onclick=()=>{stop();$('#target').value=mode;$('#seat').value=seat;target();dialog.showModal()}
$('#cancel').onclick=()=>{dialog.close();stop();$('#target').value=mode;$('#seat').value=seat;target();heartbeat()}
$('#start').onclick=async()=>{
 mode=$('#target').value;seat=+$('#seat').value
 if(mode==='contest'){
  try{await fixedSeat()}catch{$('#notice').textContent='PC의 그루 10 설정 확인';return}
 }else token=''
 configured=true
 dialog.close();begin()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
dialog.showModal()
