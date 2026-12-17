import React,{useState,useEffect,useRef} from 'react'
import {View,Text,Pressable,StyleSheet,ScrollView,AppState,Vibration,Linking,StatusBar} from 'react-native'
import {CameraView,useCameraPermissions} from 'expo-camera'
import {useKeepAwake} from 'expo-keep-awake'
import * as Store from 'expo-secure-store'
import {File} from 'expo-file-system'
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator'

let base='https://nyang-speed-10.vercel.app/api'
const contest='https://ai-cheating-contest-999432383179.asia-northeast3.run.app/api'
const local='http://127.0.0.1:8791'
let access=''
let remote=false
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
// 공식 서버 상태(조회 응답과 스트림 이벤트 공통)를 앱 형식으로 바꾼다
const toState=q=>q&&q.mode&&q.question_no!=null?{mode:q.mode,no:q.question_no,left:q.remaining_ms,round:q.mode+'-'+q.question_no,
 phase:({open:'live',lobby:'idle',revealed:'reveal',finished:'done'})[q.phase]||'idle',
 submitted:(q.slots||[]).filter(s=>Number(s.choice)>0).map(s=>Number(s.slot))}:null

async function api(path,data,ms=4000){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),ms)
 try{
  const official=path==='/official-status'||path==='/answer'
  const url=official?contest+(data?'/answer':'/state'):(remote?base:local)+path
  const headers=official?{'Cache-Control':'no-cache'}:remote?{Authorization:'Bearer '+access}:{'X-Nyang-App':'expo'}
  const payload=path==='/answer'?{token:data.token,choice:data.choice}:data
  const r=await fetch(url,{signal:controller.signal,headers:{...headers,...(data?{'Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(payload)}:{})})
  if(path==='/official-status'&&r.ok)return toState(await r.json())
  if(path==='/answer')return await r.json()
  if(!r.ok)throw Error(path)
  return await r.json()
 }finally{clearTimeout(timer)}
}
async function capture(cam,old=false,legacy=false){
 if(!old){
  try{
   const image=await cam._cameraRef.current.nyangFrame(legacy)
   if(image?.startsWith('/9j/'))return {image,method:legacy?'legacy':'preview'}
  }catch{}
 }
 return {image:await original(cam),method:old?'original':'fallback'}
}
async function original(cam){
 const photo=await cam.takePictureAsync({quality:.93,shutterSound:false})
 let out
 try{
  const unit=Math.floor(Math.min(photo.width/4,photo.height/3))
  const w=unit*4,h=unit*3
  const crop={width:w,height:h,originX:Math.floor((photo.width-w)/2),originY:Math.floor((photo.height-h)/2)}
  out=await manipulateAsync(photo.uri,[{crop},{resize:{width:Math.min(w,768),height:Math.min(h,576)}}],{compress:.82,format:SaveFormat.JPEG,base64:true})
  return out.base64
 }finally{
  for(const uri of new Set([photo.uri,out?.uri]))if(uri){try{new File(uri).delete()}catch{}}
 }
}
function Button({title,onPress,disabled,accent}){
 return <Pressable disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,accent&&s.accent,(pressed||disabled)&&{opacity:.45}]}>
  <Text style={[s.bold,accent&&{color:'#102e26'}]}>{title}</Text></Pressable>
}
function Live({user,exit,bench}){
 const cam=useRef(null)
 const [timing,setTiming]=useState('')
 const [ready,setReady]=useState(false),[message,setMessage]=useState('카메라 준비 중'),[mode,setMode]=useState('공식 서버')
 useEffect(()=>{
  const listener=AppState.addEventListener('change',v=>{if(v!=='active')exit()})
  let stopped=false,close=null
  const show=t=>{if(!stopped)setMessage(t)}
  // 공식 서버 이벤트 스트림(SSE): 문제가 열리는 순간 받는다. 끊기면 0.5초 뒤 다시 연결한다.
  function stream(onState){
   let xhr,seen=0,buffer='',timer
   const open=()=>{
    if(stopped)return
    xhr=new XMLHttpRequest();seen=0;buffer=''
    xhr.open('GET',contest+'/stream')
    xhr.setRequestHeader('Accept','text/event-stream')
    xhr.setRequestHeader('Cache-Control','no-cache')
    xhr.onprogress=()=>{
     const text=xhr.responseText||''
     buffer+=text.slice(seen);seen=text.length
     const frames=buffer.split(/\r?\n\r?\n/);buffer=frames.pop()
     for(const f of frames){
      if(!/^event:\s*(round_start|snapshot|reveal|mode|final)\s*$/m.test(f))continue
      try{const v=JSON.parse(f.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join(''));const q=toState(v.state||v);if(q)onState(q)}catch{}
     }
     if(seen>2e6)xhr.abort()
    }
    xhr.onloadend=()=>{if(!stopped)timer=setTimeout(open,500)}
    xhr.send()
   }
   open()
   return ()=>{clearTimeout(timer);xhr?.abort()}
  }
  async function loop(){
   let state=null,wake=null,streamAt=0,lastWarm=0
   const update=(q,fromStream)=>{q.at=Date.now();if(fromStream)streamAt=q.at;state=q;wake?.()}
   const nap=ms=>new Promise(r=>{wake=r;setTimeout(r,ms)})
   close=stream(q=>update(q,true))
   // 스트림이 끊겼을 때를 위한 보조 조회. 요청을 보낸 뒤 스트림이 더 새 상태를 받았으면 버린다.
   ;(async()=>{while(!stopped){const sent=Date.now();try{const q=await api('/official-status');if(q&&sent>=streamAt)update(q)}catch{}await wait(500)}})()
   const handled=new Set()
   while(!stopped){
    const q=state
    if(!q){show('공식 서버 연결 중');await nap(300);continue}
    setMode('공식 서버 · '+(q.mode==='practice'?'연습':'대회'))
    if(q.phase!=='live'){
     show(({idle:'문제 시작 대기',reveal:'정답 공개 · 다음 문제 대기',done:'종료'})[q.phase]||'대기')
     // 대기 중에 AI 서버와 OpenAI 연결을 데워 둔다
     if(remote&&Date.now()-lastWarm>8000){lastWarm=Date.now();api('/warm').catch(()=>{})}
     await nap(1000);continue
    }
    if(handled.has(q.round)){await nap(1000);continue}
    handled.add(q.round)
    if(q.submitted?.includes(user.seat)){show(q.no+'번 · 이미 제출됨');continue}
    await attack(q,()=>state)
   }
  }
  // 한 문제 풀이: 사진을 0.25초 간격으로 최대 3장까지 겹쳐 보내고, 번호가 맞는 첫 답을 바로 제출한다.
  // 문제가 막 바뀐 순간의 사진은 이전 화면일 수 있어 다음 사진이 그 몫을 메운다.
  async function attack(q,now){
   const round=q.round,opened=Date.now(),deadline=q.at+(Number.isFinite(q.left)?q.left:15000)
   show(q.no+'번 · 자동 촬영');setTiming('')
   let winner=null,last=null,inflight=0,shots=0
   const alive=()=>!stopped&&!winner&&now().round===round&&now().phase==='live'&&Date.now()<deadline-400
   const w=await new Promise(resolve=>{(async()=>{
    while(alive()&&shots<12){
     if(inflight>=3){await wait(30);continue}
     shots++
     const t0=Date.now()
     let pic
     try{pic=await capture(cam.current)}catch{await wait(150);continue}
     const t1=Date.now()
     if(!alive())break
     inflight++
     if(shots===1)show(q.no+'번 · AI 풀이 중')
     api('/solve',{image:pic.image,captureMs:t1-t0},6000).then(a=>{
      last={a,t0,t1,t2:Date.now(),method:pic.method}
      if(!winner&&[1,2,3,4].includes(a.choice)&&(a.number===0||a.number===q.no)){winner=last;resolve(winner)}
     },()=>{}).finally(()=>{inflight--})
     await wait(250)
    }
    while(inflight>0&&!winner&&!stopped)await wait(30)
    resolve(winner)
   })()})
   if(stopped)return
   if(!w){show(last?'문제와 보기 4개를 맞춰 주세요':'인식 실패 · 새 문제 대기');return}
   const cur=now()
   if(cur.round!==round||cur.phase!=='live'||Date.now()>deadline-300)return
   const breakdown='전체 '+(w.t2-opened)+'ms · 촬영 '+(w.t1-w.t0)+'ms · AI '+(w.t2-w.t1)+'ms · 사진 '+shots+'장'
   setTiming(breakdown)
   show(w.a.choice+'번 제출 중')
   try{
    const r=await api('/answer',{mode:'contest',token:user.token,choice:w.a.choice},5000)
    if(stopped)return
    if(!r.ok)show(r.message||r.error||'접수 확인 필요')
    else{
     Vibration.vibrate(90)
     setTiming(breakdown+'\n제출 '+(Date.now()-w.t2)+'ms · '+(w.method==='preview'?'빠른 촬영':'일반 촬영'))
     show(r.question_no+'번 문제 · '+r.choice+'번 제출 · '+r.elapsed+'초'+(r.correct===undefined?'':r.correct?' · 정답 '+r.points+'점':' · 오답'))
    }
   }catch{show('접수 미확인 · 프로젝터 확인')}
  }
  async function compare(){
   const url='http://127.0.0.1:18792'
   while(!stopped){
    try{
     const q=await (await fetch(url+'/next',{headers:{'Cache-Control':'no-cache'}})).json()
     if(stopped)return
     if(q.done){show('비교 완료');return}
     if(!q.id){show('PC 문제 화면을 맞춰 주세요');await wait(250);continue}
     show(q.old?'1.0.3 촬영':'1.0.4 촬영')
     const t=Date.now()
     const {image,method}=await capture(cam.current,false,q.old)
     const ms=Date.now()-t
     if(stopped)return
     setTiming(method+' · '+ms+'ms')
     await fetch(url+'/frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:q.id,method,image,ms})})
    }catch{show('USB 테스트 연결 대기');await wait(800)}
   }
  }
  if(ready){if(bench)compare();else loop()}
  return ()=>{stopped=true;close?.();listener.remove()}
 },[ready])
 return <ScrollView contentContainerStyle={s.live}>
  <View style={s.row}><Text style={s.title}>그루 10</Text><Text style={s.mint}>{bench?'USB 비교 · 제출 없음':mode}</Text></View>
  <View style={s.preview}>
   <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" animateShutter={false}
    onCameraReady={()=>setReady(true)} onMountError={()=>setMessage('카메라를 열 수 없습니다')}/>
   <View pointerEvents="none" style={s.frame}/>
  </View>
  <View style={s.panel}>
   <Text style={s.mint}>{bench?'촬영 비교':'자동 인식'}   /   4 : 3</Text>
   <Text style={s.title}>{message}</Text>
   {!!timing&&<Text style={s.sub}>{timing}</Text>}
   <Text style={s.sub}>문제 번호와 보기 4개가 모두 들어오도록 맞춰 주세요.</Text>
   <Button title="멈추고 설정" onPress={exit}/>
  </View>
 </ScrollView>
}
export default function App(){
 useKeepAwake()
 const [permission,request]=useCameraPermissions()
 const seat=10
 const [token,setToken]=useState(''),[active,setActive]=useState(false)
 const [notice,setNotice]=useState('연결 확인 중'),[online,setOnline]=useState(false)
 async function connect(renew=false){
  setOnline(false)
  setNotice('연결 확인 중')
  try{
   let pair=JSON.parse((await Store.getItemAsync('nyang10'))||'null')
   if(renew===true||!pair?.device){
    const response=await fetch(local+'/seat',{method:'POST',headers:{'Content-Type':'application/json','X-Nyang-App':'expo'},body:JSON.stringify({seat:10})})
    if(!response.ok)throw Error('pair')
    pair=await response.json()
    if(!pair.token||pair.seat!==10)throw Error('pair')
    await Store.setItemAsync('nyang10',JSON.stringify(pair))
   }
   setToken(pair.token)
   access=pair.device||''
   if(pair.base&&/^https:\/\/[a-z0-9-]+\.vercel\.app\/api$/.test(pair.base))base=pair.base
   remote=!!access
   const health=await api('/health')
   if(!health.ready)throw Error('health')
   setOnline(true)
   setNotice(remote?'서버 연결 완료 · 그루 10 고정':'PC 연결 완료 · USB 유지')
  }catch{setNotice(remote?'서버 연결을 확인하세요':'처음 연결할 때는 PC와 USB 연결이 필요합니다')}
 }
 useEffect(()=>{connect()},[])
 async function start(bench=false){
  if(!permission?.granted){
   if(permission?.canAskAgain===false){await Linking.openSettings();return}
   if(!(await request()).granted)return
  }
  setActive(bench===true?'bench':'live')
 }
 return <View style={s.root}><StatusBar hidden/>
 {active?<Live bench={active==='bench'} user={{seat,token}} exit={()=>setActive(false)}/>:
 <ScrollView contentContainerStyle={s.wrap}>
  <View style={s.row}><Text style={s.title}>ฅ 냥이냥이</Text><Text style={s.mint}>공식 서버</Text></View>
  <View style={s.card}>
   <Text style={s.sub}>{notice}</Text>
   <Text style={{fontSize:44,fontWeight:'800',color:'white'}}>그루 10</Text>
   <Text style={s.mint}>{token?'토큰  '+token:'연결 대기'}</Text>
  </View>
  <Text style={s.bold}>세로로 들고 문제를 맞춰 주세요</Text>
  <Text style={s.sub}>4:3 영역에 문제 번호와 보기 4개를 담아 주세요. 사진을 OpenAI에 보내고 첫 답을 자동으로 제출합니다.</Text>
  {online?<Button accent title="자동 인식 시작" disabled={!token} onPress={start}/>:<Button title="다시 연결" onPress={()=>connect()}/>}
  <Pressable style={{padding:10,alignItems:'center'}} onPress={()=>start(true)}><Text style={s.sub}>USB 촬영 비교 · PC로 사진 전송 · 제출 없음</Text></Pressable>
  <Pressable style={{padding:10,alignItems:'center'}} onPress={()=>connect(true)}><Text style={s.sub}>USB로 다시 등록</Text></Pressable>
 </ScrollView>}</View>
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:'#0d191e'},wrap:{paddingHorizontal:22,paddingVertical:50,gap:18,flexGrow:1,justifyContent:'center'},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
 title:{fontSize:23,fontWeight:'800',color:'white'},bold:{fontSize:16,color:'white',fontWeight:'700'},
 mint:{fontWeight:'700',color:'#85efbc',fontSize:16},sub:{fontSize:13,color:'#bcced0',lineHeight:20},
 grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:7},
 tile:{width:'19%',alignItems:'center',borderRadius:12,paddingVertical:11,backgroundColor:'#21363e'},
 accent:{backgroundColor:'#85efbc'},button:{backgroundColor:'#284149',paddingVertical:14,paddingHorizontal:19,borderRadius:14,alignItems:'center'},
 live:{flexGrow:1,justifyContent:'center',paddingHorizontal:12,paddingVertical:46,gap:24},card:{padding:24,borderRadius:24,backgroundColor:'#20363e',gap:12},
 preview:{width:'100%',aspectRatio:4/3,overflow:'hidden',borderRadius:18},
 frame:{...StyleSheet.absoluteFillObject,borderColor:'#85efbc',borderWidth:3,borderRadius:18},
 panel:{width:'100%',gap:15,paddingHorizontal:6}
})

