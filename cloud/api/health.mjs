import {authorized} from '../auth.mjs'
export default function health(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!authorized(req))return res.status(401).json({ready:false})
 return res.json({ready:Boolean(process.env.OPENAI_API_KEY?.trim())})
}
