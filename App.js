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

async function api(path,data,ms=4000){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),ms)
 try{
  const official=path==='/official-status'||path==='/answer'
  const url=official?contest+(data?'/answer':'/state'):(remote?base:local)+path
  const headers=official?{'Cache-Control':'no-cache'}:remote?{Authorization:'Bearer '+access}:{'X-Nyang-App':'expo'}
  const payload=path==='/answer'?{token:data.token,choice:data.choice}:data
  const r=await fetch(url,{signal:controller.signal,headers:{...headers,...(data?{'Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(payload)}:{})})
  if(path==='/official-status'&&r.ok){
   const q=await r.json()
   return {mode:q.mode,no:q.question_no,left:q.remaining_ms,round:q.mode+'-'+q.question_no,
    phase:({open:'live',lobby:'idle',revealed:'reveal',finished:'done'})[q.phase]||'idle',
    submitted:(q.slots||[]).filter(s=>Number(s.choice)>0).map(s=>Number(s.slot))}
  }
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
  out=await manipulateAsync(photo.uri,[{crop},{resize:{width:Math.min(w,1408),height:Math.min(h,1056)}}],{compress:.83,format:SaveFormat.JPEG,base64:true})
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
  let stopped=false
  const show=t=>{if(!stopped)setMessage(t)}
  async function loop(){
   let key='',attempts=0,locked=false,revealAt=0
   while(!stopped){
    try{
     const q=await api('/official-status')
     if(stopped)return
     setMode('공식 서버 · '+(q.mode==='practice'?'연습':'대회'))
     if(q.phase!=='live'){
      show(({idle:'문제 시작 대기',reveal:'정답 공개 · 다음 문제 대기',done:'종료'})[q.phase]||'대기')
      if(q.phase==='reveal'){
       if(!revealAt)revealAt=Date.now()
       await wait(Date.now()-revealAt<4500?160:320)
      }else{revealAt=0;await wait(320)}
      continue
     }
     revealAt=0
     if(q.round!==key){
      key=q.round;attempts=0;locked=q.submitted?.includes(user.seat);setTiming('')
      if(locked)show(q.no+'번 · 이미 제출됨')
     }
     if(locked){await wait(q.left<1000?200:800);continue}
     if(attempts>=4){show('인식 실패 · 새 문제 대기');await wait(1100);continue}
     attempts++
     const started=Date.now()
     show(q.no+'번 · 자동 촬영')
     const {image,method}=await capture(cam.current,attempts>2)
     const captured=Date.now()
     if(stopped)return
     show(q.no+'번 · AI 풀이 중')
     const answer=await api('/solve',{image,captureMs:captured-started},9500)
     const solved=Date.now()
     if(stopped)return
     const breakdown='전체 '+(solved-started)+'ms · 촬영 '+(captured-started)+'ms · AI '+(solved-captured)+'ms'
     setTiming(breakdown)
     if(![1,2,3,4].includes(answer.choice)||(answer.number>0&&answer.number!==q.no)){
      show('문제와 보기 4개를 맞춰 주세요');await wait(60);continue
     }
     const current=Date.now()-started+1800<q.left?q:await api('/official-status')
     if(stopped)return
     if(current.phase!=='live'||current.round!==key||current.left<350||!Number.isFinite(q.left)||Date.now()-started>q.left-350)continue
     if(current.submitted.includes(user.seat)){locked=true;show('이미 제출됨');continue}
     locked=true
     show(answer.choice+'번 제출 중')
     try{
      const r=await api('/answer',{mode:'contest',token:user.token,choice:answer.choice},5000)
      if(stopped)return
      if(!r.ok)show(r.message||r.error||'접수 확인 필요')
      else{
       Vibration.vibrate(90)
       setTiming(breakdown+'\n제출 '+(Date.now()-solved)+'ms · '+(method==='preview'?'빠른 촬영':'일반 촬영'))
       show(r.question_no+'번 문제 · '+r.choice+'번 제출 · '+r.elapsed+'초'+(r.correct===undefined?'':r.correct?' · 정답 '+r.points+'점':' · 오답'))
      }
     }catch{show('접수 미확인 · 프로젝터 확인')}
    }catch(e){
     show(e.message==='/solve'?'AI 요청 실패 · 연결 확인':'카메라와 네트워크 확인')
     await wait(1400)
    }
   }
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
  return ()=>{stopped=true;listener.remove()}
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

