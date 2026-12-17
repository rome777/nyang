import {authorized} from '../auth.mjs'
import {warm} from '../solver.mjs'
// 문제 대기 중 휴대폰이 주기적으로 불러 함수 인스턴스와 OpenAI 연결을 데워 둔다
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 if(!authorized(req))return res.status(401).json({})
 try{return res.json({ok:await warm()})}catch{return res.json({ok:false})}
}
