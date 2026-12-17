// Grayscale gradient cells. Skip the header clock and the outer frame.
export function fingerprint({width:w,height:h,data}) {
  const cells = new Float32Array(24*14)
  let energy=0
  for(let y=Math.floor(.14*h);y<h*.96;y++){
    for(let x=Math.floor(.035*w);x<w*.96;x++){
      const i=(y*w+x)*4+1
      const d=Math.max(Math.abs(data[i]-data[i-4]),Math.abs(data[i]-data[i-w*4]))
      if(d<24)continue
      cells[Math.floor(y*14/h)*24+Math.floor(x*24/w)] += d
      energy+=d
    }
  }
  if(energy<w*h*.35)return null
  return Array.from(cells,v=>v/energy)
}
export function distance(a,b){
  if(!a||!b)return Infinity
  return a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)/2
}
export function scanner({solve,send,status,now=Date.now,history={}}) {
  let prev, locked=history.fp, active, retry=0, stopped=false, lastKey=history.key||''
  const report=(...args)=>{if(!stopped)status(...args)}
  async function run(job,photo){
    try{
      report('풀이 중')
      const result=await solve(photo,job.controller.signal)
      if(active!==job||stopped)return
      if(!result || !Number.isInteger(result.choice)||result.choice<1||result.choice>4||
         !result.key||result.remaining<=Math.ceil((now()-job.start)/1000)){
        retry=now()+160
        return report('다시 인식 중')
      }
      if(result.key===lastKey){locked=job.fp;return report('다음 문제 대기')}
      job.answer=result
      report('화면 확인 중')
    }catch{
      if(active===job){retry=now()+550;report('AI 연결 확인 중')}
    }finally{if(active===job&&!job.answer)active=null}
  }
  async function frame(fp,photo){
    if(stopped)return
    const stable=distance(prev,fp)<.22
    prev=fp
    if(active?.sending)return
    if(active && (now()-active.start>8000 || (stable && distance(fp,active.fp)>.32))){
      active.controller.abort()
      active=null
    }
    if(!fp){if(!active)report('문제와 보기 4개를 맞춰 주세요');return}
    if(!active&&distance(locked,fp)<.33)return
    if(active?.answer && distance(fp,active.fp)<.23){
      const job=active, {choice,key,remaining}=job.answer
      if(now()-job.start>=(remaining-1)*1000){active=null;return report('시간 확인 중')}
      job.sending=true
      locked=job.fp
      lastKey=key
      history.fp=locked
      history.key=key
      report('제출 중')
      try{report('완료',await send(choice))}
      catch{report('접수 미확인 · 내 자리 확인')}
      finally{active=null}
      return
    }
    if(!active&&stable&&now()>=retry){
      active={fp,start:now(),controller:new AbortController()}
      void run(active,photo)
    }
  }
  return {frame,waiting:()=>!active&&!stopped,stop(){stopped=true;active?.controller.abort();active=null}}
}

export function focusScore({width,height,data}){
 let energy=0
 const stride=width*4
 for(let y=Math.max(1,Math.floor(height*.14));y<height-1;y++){
  for(let x=1;x<width-1;x++){
   const i=y*stride+x*4+1
   const lap=4*data[i]-data[i-4]-data[i+4]-data[i-stride]-data[i+stride]
   energy+=lap*lap
  }
 }
 return energy/(width*height)
}
