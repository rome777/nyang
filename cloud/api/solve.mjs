import {waitUntil} from '@vercel/functions'
import {observe} from '../metrics.mjs'
import {revision} from '../revision.mjs'
import {authorized} from '../auth.mjs'
import {solve} from '../solver.mjs'
// 휴대폰이 한 문제에 사진 여러 장을 이어 보낼 수 있으므로 동시 요청을 막지 않는다
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!authorized(req))return res.status(401).json({})
 if(req.method!=='POST')return res.status(405).json({})
 const image=req.body?.image
 if(typeof image!=='string'||!image.startsWith('/9j/')||image.length>3500000)return res.status(400).json({})
 const start=Date.now()
 try{
  // 인증된 비교 요청은 공식 서버 조회와 참가자 통계 기록을 모두 건너뛴다.
  const test=req.body?.evaluation
  const evaluating=['v1','v2'].includes(test)
  let calls=0
  const result=await solve(image,undefined,{control:evaluating?test==='v1':undefined,onDispatch:()=>calls++})
  if(evaluating)return res.json({...result,revision,version:test,calls,ms:Date.now()-start,model:process.env.NYANG_MODEL||'gpt-4.1-mini'})
  if(result.choice)waitUntil(observe(Date.now()-start,revision,req.body?.captureMs).catch(()=>{}))
  return res.json(result)
 }
 catch{return res.status(502).json({error:'solve_failed'})}
}
