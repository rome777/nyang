import {ACTIVE_POLICY} from '../solver.mjs'
import {authorized} from '../auth.mjs'
export default function health(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!authorized(req))return res.status(401).json({ready:false})
 return res.json({policy:ACTIVE_POLICY,ready:Boolean(process.env.OPENAI_API_KEY?.trim())})
}
