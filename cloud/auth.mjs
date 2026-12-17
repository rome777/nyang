import {timingSafeEqual} from 'node:crypto'
export function authorized(req){
 const key=process.env.NYANG_DEVICE?.trim()
 if(!key||key.length<32)return false
 const a=Buffer.from(req.headers.authorization||'')
 const b=Buffer.from('Bearer '+key)
 return a.length===b.length&&timingSafeEqual(a,b)
}
