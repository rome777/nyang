import {solve} from './cloud/solver.mjs'
export const models=['gpt-4.1-mini','gpt-5.4-nano','gpt-4o-mini','gpt-5.4-mini','gpt-4.1-mini low','gpt-6-luna','gpt-5.6-luna']
export async function compareModels(image,n,answer,choices=models){
 const out={}
 for(let i=0;i<choices.length;i++){
  const model=choices[(n-1+i)%choices.length]
  const start=performance.now()
  let tokens={}
  try{
   const a=await solve(image,(url,init)=>{
    const body=JSON.parse(init.body)
    body.model=model.split(' ')[0]
    if(model.endsWith(' low'))body.input[0].content[1].detail='low'
    if(model.startsWith('gpt-5')||model.startsWith('gpt-6')){
     delete body.temperature
     body.reasoning={effort:'none'}
    }
    return fetch(url,{...init,body:JSON.stringify(body)}).then(r=>({
     ok:r.ok,status:r.status,json:async()=>{
      const data=await r.json()
      tokens={input:data.usage?.input_tokens,output:data.usage?.output_tokens,cached:data.usage?.input_tokens_details?.cached_tokens||0}
      return data
     }
    }))
   })
   out[model]={...tokens,ms:Math.round(performance.now()-start),retry:!!a.retried,read:a.number===n&&!!a.choice,correct:a.number===n&&a.choice===answer}
  }catch(e){
   console.log(n,model,e.name,e.message.slice(0,25))
   if(e.message==='AI HTTP 400'||e.message==='AI HTTP 403')throw e
   out[model]={ms:Math.round(performance.now()-start),read:false,correct:false,error:true}
  }
 }
 return out
}
