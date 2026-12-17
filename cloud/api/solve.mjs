import {waitUntil} from '@vercel/functions'
import {observe} from '../metrics.mjs'
import {revision} from '../revision.mjs'
import {authorized} from '../auth.mjs'
import {solve} from '../solver.mjs'
let busy=false
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!authorized(req))return res.status(401).json({})
 if(req.method!=='POST')return res.status(405).json({})
 const image=req.body?.image
 if(typeof image!=='string'||!image.startsWith('/9j/')||image.length>3500000)return res.status(400).json({})
 if(busy)return res.status(429).json({})
 busy=true
 const start=Date.now()
 try{
  const result=await solve(image)
  if(result.choice)waitUntil(observe(Date.now()-start,revision,req.body?.captureMs).catch(()=>{}))
  return res.json(result)
 }
 catch{return res.status(502).json({error:'solve_failed'})}
 finally{busy=false}
}
