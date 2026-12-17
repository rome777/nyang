import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const entries=execFileSync('git',['log','--format=%H%x09%cI%x09%s'],{encoding:'utf8'}).trim().split('\n')
// 리포트에서 해시 대신 보여 줄 이름: 커밋 시각(KST)과 그 시점 app.json의 앱 버전
const appAt=sha=>{try{return JSON.parse(execFileSync('git',['show',sha+':app.json'],{encoding:'utf8'})).expo.version}catch{return null}}
const notes={
 'c940fff':['전체 시간은 촬영 시작부터 풀이 응답까지입니다. 제출 왕복은 별도 표시합니다.','카메라와 AI 모델은 1.0.4와 동일합니다.'],
 '5b51112':['같은 이미지에서 모델별 판독과 정답을 구분하고 요청 순서를 바꿔 비교했습니다.','기존 모델이 PC 생성 이미지 20개를 모두 맞혔습니다.'],

 'dea0474':['첫 프레임 처리 시간을 대기 시간에 포함하고 문제 전환 직후의 확인 간격을 단축했습니다.','두 번째 시도까지 미리보기를 사용하고 그다음부터 원본 사진으로 다시 확인합니다.'],

 '7ac82ec':['Expo Camera를 소스에서 직접 컴파일하도록 전환했습니다.','APK 안의 네이티브 메서드와 실기기 촬영 경로를 함께 검사합니다.'],
 'c48f238':['Android에서 연속 두 프레임을 비교한 뒤 파일 저장 없이 JPEG를 만듭니다. 판독 실패 후 재촬영 대기는 650ms에서 120ms로 줄였습니다.','실기기에서 새 경로 10회 모두 기존 촬영으로 전환됐습니다. 네이티브 메서드가 누락돼 배포를 교체했습니다.'],
 'f5fd353':['AI 응답을 문항 번호와 선택지로 압축하고 지연 시 같은 이미지를 한 번 더 요청합니다.','동일 이미지 20장으로 AI 처리 시간 중앙값 825 → 624.5ms, 정답 20 → 20개.'],

 '1b576d6':['로컬 제출을 자동 동기화하고 공식 서버에서 확인한 결과를 별도로 기록합니다. 같은 문제의 접수 시간과 정답률을 비교합니다.','공식 기록은 클라우드 풀이 서버 기준입니다.'],

 '1e3d9a0':['그루 10 고정, 사진 자동 인식, 4:3 촬영, 인증 API와 로컬 출제실 도입.','앱 설치와 클라우드 연결을 확인했습니다.'],
 'a6a7826':['투명 배경 고양이 PNG를 추가했습니다.','이미지 변경만 있어 성능 비교에서는 제외합니다.'],
 '0e98586':['60초 연습을 최대 10초로 단축하고 전원 제출 시 대기를 제거했습니다. 판독 실패 대기를 650ms에서 160ms로 줄였습니다.','테스트 15개와 모의 2문제 연속 제출 통과. 진행 속도와 AI 응답 시간은 다른 지표입니다.'],
 '32d3d7c':['접속 중과 인식 중을 분리했습니다. 참여자만 전원 제출 조건에 포함합니다.','그루 10의 접속 표시를 실기기에서 확인했습니다.']
}
const history=entries.map(line=>{
 const [sha,date,title]=line.split('\t'),id=sha.slice(0,10)
 const [change,test]=notes[id.slice(0,7)]||['변경 파일 · '+execFileSync('git',['show','--format=','--name-only',sha],{encoding:'utf8'}).trim().split('\n').join(', '),'비교 가능한 실측은 서버별 리포트에서 확인하세요.']
 const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return {id,at:Date.parse(date),app:appAt(sha),name:escape(title),change:escape(change),test:escape(test)}
})
writeFileSync('cloud/public/versions.json',JSON.stringify(history))
writeFileSync('cloud/revision.mjs',"export const revision='"+history[0].id+"'\n")
