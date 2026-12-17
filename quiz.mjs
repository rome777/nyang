import {createHash,randomUUID} from 'node:crypto'
export const sample=`실제 휴대폰에서 Expo 프로젝트를 바로 실행하는 앱은?|Expo Go|GitHub|Postman|Docker|1
앱에서 외부 AI 서비스의 비밀 키를 보관할 위치는?|앱 화면|공개 저장소|백엔드 환경 변수|앱 번들|3
JSON 본문으로 답안을 전송할 때 사용하는 HTTP 메서드는?|GET|POST|HEAD|OPTIONS|2
사진에서 글자를 추출하는 기술은?|TTS|DNS|SQL|OCR|4
카메라를 사용하기 전에 앱이 사용자에게 요청해야 하는 것은?|연락처|카메라 권한|위치 공유|알림|2
서버가 요청을 성공적으로 처리했을 때 쓰는 상태 코드는?|200|400|404|500|1
이미지 업로드 시간을 줄이는 데 가장 직접적인 방법은?|화면 회전|원본 복사|이미지 압축|글꼴 변경|3
Expo 앱에서 파일 기반 화면 이동을 담당하는 것은?|NumPy|Expo Router|OpenCV|Pandas|2
JSON에서 정수로 표현된 값은?|"2"|true|null|2|4
서버 상태를 확인하는 예시 경로는?|/health|/login|/answer|/image|1
여러 데이터 중 중복을 제거하는 자바스크립트 자료구조는?|Array|Date|Set|Promise|3
브라우저에서 비동기 HTTP 요청을 보낼 때 사용하는 함수는?|alert|fetch|parseInt|prompt|2
문자와 이미지를 함께 이해하는 모델은?|멀티모달 모델|선형 회귀|결정 트리|군집 모델|1
사용자 인증이 필요한 요청에 인증 정보가 없을 때의 HTTP 코드는?|201|302|404|401|4
1초에 10번 화면을 검사한다면 검사 간격은?|10ms|100ms|500ms|1ms|2
React에서 컴포넌트의 상태를 관리하는 훅은?|useRef|useMemo|useState|useId|3
데이터를 암호화해 웹으로 전송하는 프로토콜은?|HTTPS|HTTP|FTP|Telnet|1
카메라 화면에서 분석할 영역을 뜻하는 약어는?|CPU|URL|SDK|ROI|4
실제 정답이 20개 중 18개라면 정답률은?|80%|85%|90%|95%|3
서버 응답을 조각 단위로 받아 바로 표시하는 방식은?|캐싱|스트리밍|정렬|압축|2`
export function parse(text){
 const lines=text.trim().split(/\r?\n/)
 if(lines.length>100)throw Error('최대 100문제까지 가능합니다.')
 return lines.map((line,i)=>{
  const fields=line.split('|').map(v=>v.trim())
  if(fields.length!==6||!fields[0]||fields[0].length>80||fields.slice(1,5).some(v=>!v||v.length>32)||!(/^[1-4]$/).test(fields[5]))throw Error((i+1)+'번째 줄을 확인하세요. 문제 80자, 보기당 32자 이내, 정답은 1~4입니다.')
  return {title:fields[0],options:fields.slice(1,5),answer:Number(fields[5])}
 })
}
// 공식 대회의 문제당 시간. 정답은 이 시간 동안 1,000점에서 500점까지 선형으로 깎인다.
export const QUESTION_SECONDS=15
export function contest(now=Date.now,onRecord=()=>{}){
 let bank=parse(sample),index=0,phase='idle',duration=QUESTION_SECONDS,deadline=0,round='',rows=[],past=[]
 const present=new Map()
 const validSeat=seat=>Number.isInteger(seat)&&seat>=1&&seat<=20
 function attendees(){
  for(const [seat,t] of present)if(now()-t>3500)present.delete(seat)
  return [...present.keys()]
 }
 function next(){
  round=randomUUID();phase='live';deadline=now()+duration*1000;rows=[]
 }
 function finish(stop=false){
  past.push({no:index+1,answer:bank[index].answer,rows})
  if(stop||index+1>=bank.length){phase='done';deadline=0}
  else{index++;next()}
 }
 function sync(){
  if(phase!=='live')return
  const seats=attendees()
  if(now()>=deadline||(rows.length&&seats.every(n=>rows.some(r=>r.seat===n))))finish()
 }
 function presence(seat,leave=false){
  if(!validSeat(seat))return
  if(leave)present.delete(seat)
  else present.set(seat,now())
  sync()
 }
 function state(){
  sync()
  const {title,options,answer}=bank[index]
  return {phase,round,no:index+1,count:bank.length,duration,left:Math.max(0,deadline-now()),title,options,participants:attendees(),
   answer:phase==='done'?answer:null,rows:phase==='live'?rows.map(({seat,choice,elapsed})=>({seat,choice,elapsed})):rows,past}
 }
 function control({action,text,seconds=QUESTION_SECONDS,expected,expectedRound}){
  sync()
  if((expected!==undefined&&expected!==phase)||(expectedRound!==undefined&&expectedRound!==round))throw Error('진행 상태가 변경되었습니다.')
  if(action==='start'&&phase!=='live'){
   if(!Number.isInteger(seconds)||seconds<1)throw Error('제한 시간을 확인하세요.')
   bank=parse(text);duration=Math.min(QUESTION_SECONDS,seconds);past=[];index=0;next()
  }else if(action==='reveal'&&phase==='live')finish()
  else if(action==='end'&&phase==='live')finish(true)
  else throw Error('진행 상태를 확인하세요.')
  return state()
 }
 function answer({token,choice,round:requested,timing}){
  sync()
  const fail=(error,message)=>({ok:false,error,message})
  if(typeof token!=='string'||!Number.isInteger(choice))return fail('invalid_request','토큰과 정수 번호가 필요합니다.')
  if(!/^LOCAL0(0[1-9]|1[0-9]|20)$/.test(token))return fail('unknown_token','연습 자리 번호 확인')
  if(choice<1||choice>4)return fail('invalid_choice','1~4 정수만 허용')
  if(requested!==undefined&&requested!==round)return fail('time_over','문제가 변경됨')
  if(phase!=='live')return fail('no_active_question','진행 중인 문제 없음')
  const seat=Number(token.slice(-2))
  if(rows.some(r=>r.seat===seat))return fail('already_answered','첫 답만 인정')
  const left=deadline-now()
  if(left<=0)return fail('time_over','시간 종료')
  const elapsed=Number((duration-left/1000).toFixed(2))
  const correct=choice===bank[index].answer
  const points=correct?Math.max(500,Math.round(1000-elapsed*500/QUESTION_SECONDS)):0
  const row={seat,choice,elapsed,correct,points}
  if(timing&&['capture','ai','check','attempts'].every(k=>Number.isInteger(timing[k])&&timing[k]>=0&&timing[k]<=60000)){
   const {capture,ai,check,attempts}=timing
   row.timing={capture,ai,check,attempts}
  }
  const result={ok:true,mode:'practice',question_no:index+1,...row}
  if(seat===10){
   const {title,options}=bank[index]
   onRecord({source:'local',mode:'local',id:round,question:createHash('sha256').update(JSON.stringify([title,options])).digest('hex'),no:index+1,at:now(),elapsed,correct,points,timing:row.timing})
  }
  rows.push(row)
  sync()
  return result
 }
 return {state,control,answer,presence}
}
