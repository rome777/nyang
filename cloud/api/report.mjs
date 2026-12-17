import {authorized} from '../auth.mjs'
import {records,save} from '../metrics.mjs'
export default async function report(req,res){
 try{
  if(req.method==='GET'){
   const source=req.query.source
   if(!['local','official'].includes(source))return res.status(400).json({})
   res.setHeader('Cache-Control','public, max-age=0, s-maxage=10')
   return res.json(await records(source))
  }
  if(req.method!=='POST'||!authorized(req))return res.status(401).json({})
  const data=req.body
  if(!data?.id||!data.question)return res.status(400).json({})
  await save(data)
  return res.json({ok:true})
 }catch(e){console.error(e.name,e.code);return res.status(503).json({error:'storage'})}
}
