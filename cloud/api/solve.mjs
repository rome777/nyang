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
 try{return res.json(await solve(image))}
 catch{return res.status(502).json({error:'solve_failed'})}
 finally{busy=false}
}
