import {readFileSync,writeFileSync} from 'node:fs'
const dataset=Object.fromEntries(['experiment','post'].map(name=>[name,JSON.parse(readFileSync('quest08/'+name+'.json')).map(({id,version,calls,ms,correct})=>({id,version,calls,ms,correct}))]))
writeFileSync('cloud/public/quest08.json',JSON.stringify(dataset))
