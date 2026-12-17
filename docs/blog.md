# 폰 세워 두고 퀴즈 맡기기

- 프로젝터 앞에 폰을 세워 두면 앱이 문제를 찍고 AI가 고른 답을 대회 서버에 바로 낸다. 나는 시작 버튼만 누른다
- 대회는 문제당 15초에 첫 답만 인정한다. 1초 늦을 때마다 33점쯤 깎인다
- 연습 20문제에서 19개를 맞혔고 18개를 3초 안에 냈다. 목표가 18개였다

## 키와 토큰 위치

- 앱 파일은 누가 받아도 열어 볼 수 있다. 그래서 OpenAI 키는 Vercel 서버에만 두고 대회 토큰은 USB로 폰 보안 저장소에 한 번 넣었다
- 사진은 서버를 거쳐 AI로 가고 답은 폰이 대회 서버에 직접 낸다

```mermaid
%%{init: {"themeVariables": {"textColor": "#ffffff", "titleColor": "#ffffff", "edgeLabelBackground": "transparent"}}}%%
graph LR
  P[프로젝터 화면] -->|카메라| A["휴대폰 앱<br/>대회 토큰 보관"]
  A -->|사진| V["Vercel AI 서버<br/>OpenAI 키 보관"]
  V -->|사진 + 지시문| O[OpenAI gpt-4.1-mini]
  O -->|번호:답| V
  V -->|번호:답| A
  A -->|토큰 + 보기 번호| C[공식 대회 서버]

  classDef screen fill:#f3e5f5,color:#6a1b9a,stroke:#6a1b9a
  classDef phone fill:#e3f2fd,color:#1565c0,stroke:#1565c0
  classDef ai fill:#fff3e0,color:#e65100,stroke:#e65100
  classDef contest fill:#e8f5e9,color:#2e7d32,stroke:#2e7d32
  class P screen
  class A phone
  class V,O ai
  class C contest
  linkStyle 0 stroke:#8e24aa,stroke-width:2px
  linkStyle 1,2,3,4 stroke:#ef6c00,stroke-width:2px
  linkStyle 5 stroke:#2e7d32,stroke-width:2px
```

## 문제 번호 확인

- AI한테 답만 묻지 않고 화면 속 문제 번호도 같이 읽게 했다 (`12:3`)
- 문제가 바뀐 직후에 찍으면 이전 화면이 찍힐 때가 있다. 그래서 0.25초 간격으로 사진을 최대 3장까지 겹쳐 보내고 번호가 맞는 첫 답만 낸다
- 번호가 다른 답은 버린다. 못 읽었으면 대충 찍지 않는다

```mermaid
%%{init: {"themeVariables": {"textColor": "#ffffff", "titleColor": "#ffffff", "edgeLabelBackground": "transparent"}}}%%
graph LR
  S[문제 시작 알림] --> K[0.25초 간격 사진 최대 3장]
  K --> AI[AI가 번호와 답 판독]
  AI -->|번호 일치| SUB[즉시 제출]
  AI -->|이전 화면| X[답 버림]
  AI -->|판독 실패| K

  classDef step fill:#e3f2fd,color:#1565c0,stroke:#1565c0
  classDef good fill:#e8f5e9,color:#2e7d32,stroke:#2e7d32
  classDef bad fill:#fdecea,color:#c62828,stroke:#c62828
  class S,K,AI step
  class SUB good
  class X bad
  linkStyle 0,1 stroke:#1565c0,stroke-width:2px
  linkStyle 2 stroke:#2e7d32,stroke-width:2px
  linkStyle 3 stroke:#c62828,stroke-width:2px
  linkStyle 4 stroke:#ef6c00,stroke-width:2px
```

## 속도

| 바꾼 것 | 전 → 후 |
|---|---|
| 사진을 저장하지 않고 미리보기에서 바로 찍기 | 촬영 2,100ms → 182ms |
| AI 대답을 "번호:답" 몇 글자로 묶기 | 825ms → 625ms |
| 사진을 768×576으로 줄이고 같은 사진을 두 번 동시에 보내기 | 600ms 안팎 → 502ms, 가장 느린 것 698ms |

- 연습에서 답이 접수되기까지 걸린 시간(중앙값)은 2.25초에서 1.68초로 줄었다
- 모델 7개를 같은 사진으로 비교했더니 gpt-4.1-mini가 20개를 다 맞히고 가장 빨랐다
- 두 번 동시에 보내는 건 가끔 생기는 몇 초짜리 지연 때문이다. 테스트 중 한 번은 29초가 걸렸다. 먼저 온 답을 쓰고 나머지는 끊는다
- AI 응답도 끝까지 기다리지 않는다. 스트리밍으로 받다가 "번호:답"이 완성되면 바로 쓴다
- 문제 시작은 0.32초마다 묻던 걸 그만두고 공식 서버 이벤트 스트림으로 받는다
- 공식 서버 상태 API에 문제 문장과 보기가 같이 온다. 그걸 읽으면 훨씬 빠르지만 규칙이 "카메라로 찍어 AI에 보낸다"라서 안 썼다

## 14강 내용

- 카메라 쪽 네이티브 코드를 건드리니 Expo Go로는 안 돌았다. EAS로 APK를 새로 빌드해서 깔았다
- "앱에 넣은 값은 다 공개된다"는 말 때문에 키를 앱에 넣지 않았다
- 하루 동안 1.0.0에서 1.0.6까지 빌드했다

## 남은 일

- 1.0.6은 아직 실기기로 재 보지 않았다. 위 502ms는 PC에서 OpenAI를 직접 부른 값이다
- 첫 문제가 여섯 번 만에 읽혀 5초 걸리던 건 이벤트 스트림과 사진 겹쳐 보내기로 고쳤다. 이것도 실기기 확인이 남았다
- 공식 서버 실전은 아직 안 돌려 봤다

리포트 https://nyang-speed-10.vercel.app/local · 소스 https://github.com/rome777/nyang
