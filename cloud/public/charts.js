// 의존성 없는 SVG 차트. 색은 index.html의 CSS 변수(--s1, --s2 ...)를 쓴다.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const tip=lines=>' tabindex="0" data-tip="'+esc(JSON.stringify(lines))+'"'
const nice=max=>{const s=[100,200,250,500,1000,2000,2500,5000,10000];const step=s.find(x=>max/x<=5)||Math.ceil(max/5);return {step,top:Math.ceil(max/step)*step||step}}
const fmt=(v,unit)=>unit==='초'?(v/1000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'초':Math.round(v).toLocaleString('ko-KR')+(unit||'')
// 둥근 끝(4px), 기준선 쪽은 직각
function bar(x,y,w,h,dir,cls,round=true){
 if(w<=0||h<=0)return ''
 const r=round?Math.min(4,dir==='up'?w/2:h/2,dir==='up'?h:w):0
 if(dir==='up')return '<path class="'+cls+'" d="M'+x+','+(y+h)+'V'+(y+r)+'Q'+x+','+y+' '+(x+r)+','+y+'H'+(x+w-r)+'Q'+(x+w)+','+y+' '+(x+w)+','+(y+r)+'V'+(y+h)+'Z"/>'
 return '<path class="'+cls+'" d="M'+x+','+y+'H'+(x+w-r)+'Q'+(x+w)+','+y+' '+(x+w)+','+(y+r)+'V'+(y+h-r)+'Q'+(x+w)+','+(y+h)+' '+(x+w-r)+','+(y+h)+'H'+x+'Z"/>'
}
export const legend=items=>'<div class="legend">'+items.map(([cls,label])=>'<span><i class="'+cls+'"></i>'+esc(label)+'</span>').join('')+'</div>'

// 가로 누적 막대: rows=[{label,parts:[값...],note}], parts 순서대로 s1,s2,s3 색
export function hstack(rows,{width=640,unit=' ms',names=[],classes=['s1','s2','s3']}={}){
 const left=Math.min(150,width*.3),right=70,rowH=40,top=8,h=top+rows.length*rowH+26
 const total=r=>r.parts.reduce((a,b)=>a+(b||0),0)
 const {step,top:max}=nice(Math.max(...rows.map(total)))
 const sx=v=>left+(width-left-right)*v/max
 let g=''
 for(let v=0;v<=max;v+=step)g+='<line class="grid" x1="'+sx(v)+'" x2="'+sx(v)+'" y1="'+top+'" y2="'+(h-24)+'"/><text class="tick" x="'+sx(v)+'" y="'+(h-8)+'" text-anchor="middle">'+fmt(v,unit)+'</text>'
 rows.forEach((r,i)=>{
  const y=top+i*rowH+8,bh=Math.min(24,rowH-14)
  let x=left
  const last=r.parts.reduce((k,v,j)=>v>0?j:k,-1)
  r.parts.forEach((v,j)=>{
   if(!(v>0))return
   const w=sx(v)-sx(0)
   g+='<g'+tip([r.label,...r.parts.map((p,k)=>[names[k],p==null?'—':fmt(p,unit)]),['합계',fmt(total(r),unit)],...(r.extra||[])])+'>'+bar(x,y,Math.max(0,w-(j<last?2:0)),bh,'right',classes[j],j===last)+'</g>'
   x+=w
  })
  g+='<text class="label" x="'+(left-10)+'" y="'+(y+bh/2+5)+'" text-anchor="end">'+esc(r.label)+'</text><text class="value" x="'+(x+8)+'" y="'+(y+bh/2+5)+'">'+fmt(total(r),unit)+'</text>'
 })
 g+='<line class="axis" x1="'+left+'" x2="'+left+'" y1="'+top+'" y2="'+(h-24)+'"/>'
 return '<svg viewBox="0 0 '+width+' '+h+'" role="img">'+g+'</svg>'
}

// 세로 누적 막대 + 기준선: cols=[{label,parts,mark,tip}]
export function vstack(cols,{width=640,height=260,unit=' ms',names=[],classes=['s1','s2','s3'],ref,refLabel}={}){
 const left=46,right=12,top=22,bottom=34,ph=height-top-bottom
 const total=c=>c.parts.reduce((a,b)=>a+(b||0),0)
 const {step,top:max}=nice(Math.max(ref||0,...cols.map(total)))
 const sy=v=>top+ph-ph*v/max
 const band=(width-left-right)/cols.length,bw=Math.min(24,band*.62)
 let g=''
 for(let v=0;v<=max;v+=step)g+='<line class="grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(v)+'" y2="'+sy(v)+'"/><text class="tick" x="'+(left-6)+'" y="'+(sy(v)+4)+'" text-anchor="end">'+fmt(v,unit)+'</text>'
 cols.forEach((c,i)=>{
  const x=left+i*band+(band-bw)/2
  let y=sy(0)
  const last=c.parts.reduce((k,v,j)=>v>0?j:k,-1)
  let marks=''
  c.parts.forEach((v,j)=>{
   if(!(v>0))return
   const hgt=sy(0)-sy(v)
   marks+=bar(x,y-hgt,bw,Math.max(0,hgt-(j<last?2:0)),'up',classes[j],j===last)
   y-=hgt
  })
  g+='<g'+tip(c.tip||[c.label,...c.parts.map((p,k)=>[names[k],p==null?'—':fmt(p,unit)])])+'><rect class="hit" x="'+(left+i*band)+'" y="'+top+'" width="'+band+'" height="'+ph+'"/>'+marks+'</g>'
  if(c.mark)g+='<text class="mark" x="'+(x+bw/2)+'" y="'+(y-6)+'" text-anchor="middle">'+esc(c.mark)+'</text>'
  if(cols.length<=24||i%2===0)g+='<text class="tick" x="'+(x+bw/2)+'" y="'+(height-bottom+18)+'" text-anchor="middle">'+esc(c.label)+'</text>'
 })
 g+='<line class="axis" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(0)+'" y2="'+sy(0)+'"/>'
 if(ref)g+='<line class="ref" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(ref)+'" y2="'+sy(ref)+'"/><text class="reflabel" x="'+(width-right)+'" y="'+(sy(ref)-6)+'" text-anchor="end">'+esc(refLabel)+'</text>'
 return '<svg viewBox="0 0 '+width+' '+height+'" role="img">'+g+'</svg>'
}

// 산점도: points=[{label,x,y,pick}], x는 ms(작을수록 좋음), y는 정답 수
export function scatter(points,{width=640,height=300,xName='AI 중앙값',yName='정답',yMax=20}={}){
 const left=46,right=24,top=16,bottom=40,pw=width-left-right,ph=height-top-bottom
 const {step,top:max}=nice(Math.max(...points.map(p=>p.x))*1.1)
 const yMin=Math.max(0,Math.floor(Math.min(...points.map(p=>p.y))/5)*5-1)
 const sx=v=>left+pw*v/max,sy=v=>top+ph-ph*(v-yMin)/(yMax-yMin)
 let g=''
 for(let v=0;v<=max;v+=step)g+='<line class="grid" x1="'+sx(v)+'" x2="'+sx(v)+'" y1="'+top+'" y2="'+(top+ph)+'"/><text class="tick" x="'+sx(v)+'" y="'+(height-bottom+18)+'" text-anchor="middle">'+fmt(v,' ms')+'</text>'
 for(let v=Math.ceil(yMin/5)*5;v<=yMax;v+=5)g+='<line class="grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(v)+'" y2="'+sy(v)+'"/><text class="tick" x="'+(left-6)+'" y="'+(sy(v)+4)+'" text-anchor="end">'+v+'</text>'
 g+='<text class="tick" x="'+(width-right)+'" y="'+(height-4)+'" text-anchor="end">'+esc(xName)+' → 느림</text><text class="tick" x="'+left+'" y="'+(top-4)+'">'+esc(yName)+' (20문제 중)</text>'
 // 이름표는 점과 다른 이름표를 피해 오른쪽 위·아래, 왼쪽 위·아래 순으로 놓는다
 const boxes=points.map(p=>[sx(p.x)-7,sy(p.y)-7,sx(p.x)+7,sy(p.y)+7])
 const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3]
 let dots='',labels=''
 for(const p of [...points].sort((a,b)=>(b.pick?1:0)-(a.pick?1:0)||a.x-b.x)){
  const cx=sx(p.x),cy=sy(p.y),w=p.label.length*7+4
  const spots=[[cx+10,cy-14,'start'],[cx+10,cy+4,'start'],[cx-10-w,cy-14,'end'],[cx-10-w,cy+4,'end'],[cx+10,cy+20,'start'],[cx-10-w,cy-30,'end']]
  const [lx,ly,anchor]=spots.find(([x,y])=>{const b=[x,y,x+w,y+14];return x>=left&&x+w<=width&&!boxes.some(o=>hit(o,b))})||spots[0]
  boxes.push([lx,ly,lx+w,ly+14])
  dots+='<g'+tip([p.label,[yName,p.y+'/20'],[xName,fmt(p.x,' ms')]])+'><circle class="hit" cx="'+cx+'" cy="'+cy+'" r="14"/><circle class="dot '+(p.pick?'s1':'s3')+'" cx="'+cx+'" cy="'+cy+'" r="'+(p.pick?7:5)+'"/></g>'
  labels+='<text class="'+(p.pick?'value':'label')+'" x="'+(anchor==='end'?lx+w:lx)+'" y="'+(ly+11)+'" text-anchor="'+anchor+'">'+esc(p.label)+'</text>'
 }
 g+=dots+labels
 return '<svg viewBox="0 0 '+width+' '+height+'" role="img">'+g+'</svg>'
}

// 문제 칸: 한 칸이 한 문제. items=[{cls,text,tip}]
export function cells(items,{size=26,gap=4}={}){
 const w=items.length*(size+gap)-gap
 let g=''
 items.forEach((it,i)=>{
  const x=i*(size+gap)
  g+='<g'+tip(it.tip)+'><rect class="'+it.cls+'" x="'+x+'" y="0" width="'+size+'" height="'+size+'" rx="5"/><text class="celltext" x="'+(x+size/2)+'" y="'+(size/2+4)+'" text-anchor="middle">'+esc(it.text)+'</text></g>'
 })
 return '<svg class="cells" viewBox="0 0 '+w+' '+size+'" width="'+w+'" height="'+size+'" role="img">'+g+'</svg>'
}

// 진행 막대 + 목표 눈금
export function meter(value,max,{width=260,target,targetLabel='',cls='s1'}={}){
 const y=6,bh=12,h=target==null?24:40,sx=v=>Math.max(0,Math.min(width,width*v/max))
 let g='<rect class="track" x="0" y="'+y+'" width="'+width+'" height="'+bh+'" rx="6"/>'
 if(value>0)g+='<rect class="'+cls+'" x="0" y="'+y+'" width="'+sx(value)+'" height="'+bh+'" rx="6"/>'
 if(target!=null){
  const x=sx(target),anchor=x>width*.8?'end':x<width*.2?'start':'middle'
  g+='<line class="target" x1="'+x+'" x2="'+x+'" y1="'+(y-4)+'" y2="'+(y+bh+4)+'"/><text class="tick" x="'+x+'" y="'+(h-2)+'" text-anchor="'+anchor+'">'+esc(targetLabel)+'</text>'
 }
 return '<svg viewBox="0 0 '+width+' '+h+'" role="img">'+g+'</svg>'
}

// 작은 히스토그램: 0.5초 칸마다 몇 문제가 들어갔나. 기준선 왼쪽은 s1, 오른쪽은 s3
export function bins(values,{width=260,step=.5,max=5,ref=3}={}){
 const n=Math.ceil(max/step),count=Array(n).fill(0)
 for(const v of values)if(Number.isFinite(v))count[Math.min(n-1,Math.floor(v/step))]++
 const h=56,base=40,top=4,hi=Math.max(1,...count),bw=width/n
 const sy=c=>(base-top)*c/hi
 let g=''
 count.forEach((c,i)=>{
  const x=i*bw,lo=i*step,up=lo+step,last=i===n-1
  g+='<g'+tip([(last?lo+'초 이상':lo+'~'+up+'초'),['문제',c+'개']])+'><rect class="hit" x="'+x+'" y="'+top+'" width="'+bw+'" height="'+(base-top)+'"/>'+(c?bar(x+1,base-sy(c),bw-2,sy(c),'up',up<=ref?'s1':'s3'):'')+'</g>'
 })
 const rx=width*ref/max
 g+='<line class="axis" x1="0" x2="'+width+'" y1="'+base+'" y2="'+base+'"/><line class="ref" x1="'+rx+'" x2="'+rx+'" y1="'+top+'" y2="'+(base+4)+'"/>'
 g+='<text class="tick" x="0" y="'+(h-2)+'">0</text><text class="tick" x="'+rx+'" y="'+(h-2)+'" text-anchor="middle">'+ref+'초</text><text class="tick" x="'+width+'" y="'+(h-2)+'" text-anchor="end">'+max+'초+</text>'
 return '<svg viewBox="0 0 '+width+' '+h+'" role="img">'+g+'</svg>'
}

// 한 줄 누적 막대 (범례 없이 칸 이름은 툴팁으로)
export function minibar(parts,{width=260,names=[],classes=['s1','s2','s3'],max,unit=' ms'}={}){
 const total=parts.reduce((a,b)=>a+(b||0),0),scale=max||total||1,bh=14
 let x=0,g='<rect class="track" x="0" y="4" width="'+width+'" height="'+bh+'" rx="4"/>'
 const last=parts.reduce((k,v,j)=>v>0?j:k,-1)
 parts.forEach((v,j)=>{
  if(!(v>0))return
  const w=width*v/scale
  g+='<g'+tip([names[j],[names[j],fmt(v,unit)]])+'>'+bar(x,4,Math.max(0,w-(j<last?2:0)),bh,'right',classes[j],j===last)+'</g>'
  x+=w
 })
 return '<svg viewBox="0 0 '+width+' 22" role="img">'+g+'</svg>'
}

// 꺾은선: points=[{label,y,text,tip}]. 값이 몇 개 안 되므로 점마다 값을 적는다
export function line(points,{width=420,height=210,ref,refLabel='',fmtv=v=>String(v),yMax,cls='s1'}={}){
 const left=12,right=12,top=26,bottom=34,pw=width-left-right,ph=height-top-bottom
 const steps=[.5,1,2,5,10,20,25,50,100]
 const hi=yMax??Math.max(ref||0,...points.map(p=>p.y))*1.2
 const step=steps.find(s=>hi/s<=4)||Math.ceil(hi/4),max=yMax??Math.ceil(hi/step)*step
 const sx=i=>points.length===1?left+pw/2:left+24+(pw-48)*i/(points.length-1),sy=v=>top+ph-ph*v/max
 let g=''
 for(let v=0;v<=max+1e-9;v+=step)g+='<line class="grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(v)+'" y2="'+sy(v)+'"/>'
 if(ref!=null)g+='<line class="ref" x1="'+left+'" x2="'+(width-right)+'" y1="'+sy(ref)+'" y2="'+sy(ref)+'"/><text class="reflabel" x="'+left+'" y="'+(sy(ref)-6)+'">'+esc(refLabel)+'</text>'
 g+='<polyline class="line" points="'+points.map((p,i)=>sx(i)+','+sy(p.y)).join(' ')+'"/>'
 points.forEach((p,i)=>{
  g+='<g'+tip(p.tip||[p.label,['값',fmtv(p.y)]])+'><circle class="hit" cx="'+sx(i)+'" cy="'+sy(p.y)+'" r="14"/><circle class="dot '+cls+'" cx="'+sx(i)+'" cy="'+sy(p.y)+'" r="6"/></g>'
  g+='<text class="value" x="'+sx(i)+'" y="'+(sy(p.y)-12)+'" text-anchor="middle">'+esc(fmtv(p.y))+'</text><text class="tick" x="'+sx(i)+'" y="'+(height-10)+'" text-anchor="'+(points.length>1&&i===0?'start':points.length>1&&i===points.length-1?'end':'middle')+'">'+esc(p.label)+'</text>'
 })
 return '<svg viewBox="0 0 '+width+' '+height+'" role="img">'+g+'</svg>'
}

// 툴팁: data-tip 을 가진 요소에 마우스나 키보드 포커스가 오면 표시
export function enableTips(root=document){
 const box=document.createElement('div');box.className='tooltip';box.hidden=true;document.body.append(box)
 const show=(el,x,y)=>{
  const lines=JSON.parse(el.dataset.tip)
  box.replaceChildren()
  const head=document.createElement('b');head.textContent=lines[0];box.append(head)
  for(const [k,v] of lines.slice(1)){const row=document.createElement('div');const val=document.createElement('strong');val.textContent=v;row.append(val,' '+k);box.append(row)}
  box.hidden=false
  const w=box.offsetWidth
  box.style.left=Math.min(innerWidth-w-8,Math.max(8,x+14))+'px';box.style.top=(y+14+scrollY)+'px'
 }
 root.addEventListener('pointermove',e=>{const el=e.target.closest('[data-tip]');if(el)show(el,e.clientX,e.clientY);else box.hidden=true})
 root.addEventListener('focusin',e=>{const el=e.target.closest('[data-tip]');if(!el)return;const r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.top)})
 root.addEventListener('focusout',()=>box.hidden=true)
 root.addEventListener('pointerleave',()=>box.hidden=true)
}
