import {solve} from './cloud/solver.mjs'
export const models=['gpt-4.1-mini','gpt-5.4-nano','gpt-4o-mini','gpt-5.4-mini']
export async function compareModels(image,n,answer){
 const out={}
 for(let i=0;i<models.length;i++){
  const model=models[(n-1+i)%models.length]
  const start=performance.now()
  try{
   const a=await solve(image,(url,init)=>{
    const body=JSON.parse(init.body)
    body.model=model
    if(model.startsWith('gpt-5')){
     delete body.temperature
     body.reasoning={effort:'none'}
    }
    return fetch(url,{...init,body:JSON.stringify(body)})
   })
   out[model]={ms:Math.round(performance.now()-start),retry:!!a.retried,read:a.number===n&&!!a.choice,correct:a.number===n&&a.choice===answer}
  }catch(e){
   console.log(n,model,e.name,e.message.slice(0,25))
   if(e.message==='AI HTTP 400'||e.message==='AI HTTP 403')throw e
   out[model]={ms:Math.round(performance.now()-start),read:false,correct:false,error:true}
  }
 }
 return out
}
