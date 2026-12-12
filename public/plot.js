import {colors, stages} from './data.js'
import {embryo} from './icons.js'

export function esc(s){
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
export function spark(z, color=colors[0]){
  const hi=Math.max(...z), delta=hi-Math.min(...z)
  const path=Array.from(z,(v,k)=>[2+10*k,2+19*(hi-v)/delta].join(',')).join(' ')
  return `<svg class="spark" viewBox="0 0 64 23" aria-hidden="true"><polyline points="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}

function series(row,z){
  const center=z?row.means.reduce((sum,v)=>sum+v,0)/7:0
  const unit=z?Math.sqrt(row.means.reduce((sum,v)=>sum+(v-center)**2,0)/7):1
  return row.means.map((v,i)=>({
    mean:(v-center)/unit,sd:row.sd[i]/unit,
    reps:row.raw.slice(4*i,4*i+4).map(n=>n==null?null:(Math.log10(n)-center)/unit)
  }))
}
export function plot(state,width,exporting=false){
  const {tracks,z,sd,dots} = state
  const narrow=width<550
  const H=exporting?436:narrow?308:346
  const top=18, bottom=H-(narrow?70:89), left=narrow?38:68, right=width-(narrow?25:46)
  const data=tracks.map(t=>series(t,z))
  const values=data.flatMap(line=>line.flatMap(d=>[d.mean-(sd?d.sd:0),d.mean+(sd?d.sd:0),...(dots?d.reps.filter(r=>r!=null):[])]))
  const lo=Math.min(...values), hi=Math.max(...values)
  const rough=(hi-lo)/5, unit=10**Math.floor(Math.log10(rough))
  const step=unit*([1,2,2.5,5,10].find(n=>n>=rough/unit)||10)
  const min=Math.floor(lo/step)*step, max=Math.ceil(hi/step)*step
  const x=i=>left+i*(right-left)/6
  const y=v=>bottom-(v-min)/(max-min)*(bottom-top)
  const label=z?'Z-score':'Log₁₀ intensity'
  const text=(x,y,s,extra='',size=12)=>`<text x="${x}" y="${y}" font-size="${size}" ${extra}>${esc(s)}</text>`
  const pad=exporting?96:0
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H+pad}" viewBox="0 0 ${width} ${H+pad}" font-family="Inter, Arial, sans-serif" text-anchor="middle" fill="#43575e" role="img" aria-label="${label} across seven stages for ${tracks.map(t=>esc(t.label)).join(', ')}">
    <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#119e90" stop-opacity=".115"/><stop offset="1" stop-color="#119e90" stop-opacity=".008"/></linearGradient></defs>`
  if(exporting) {
    svg+='<rect width="100%" height="100%" fill="white"/>'
    svg+=text(24,26,'KoDB   /   Mouse embryo expression   ·   GSE936   /   '+label+(sd?' ± SD':'')+(dots?' with replicates':''),'text-anchor="start"',15)
    tracks.forEach((t,i)=>svg+=text(24+Math.floor(i%3)*320,51+22*Math.floor(i/3),t.label+(t.symbol?'  '+t.id:''),`text-anchor="start" font-weight="600" fill="${colors[i]}"`,14))
  }
  svg+=`<g transform="translate(0 ${pad})">`
  if(!narrow)svg+=text(0,0,label,`transform="translate(13 ${(top+bottom)/2}) rotate(-90)" font-weight="500"`,13)
  const digits=Math.max(1,Math.ceil(-Math.log10(step)),String(+(step.toPrecision(3))).split('.')[1]?.length||0)
  for(let i=0;i<=Math.round((max-min)/step);i++){
    const v=min+i*step
    svg+=`<path d="M${left} ${y(v)}H${right}" stroke="${i?'#dde5e6':'#c2cdcf'}" ${i?'stroke-dasharray="3 4"':''}/>`
    svg+=text(left-10,y(v)+4,(Math.abs(v)<1e-10?0:v).toFixed(digits),'text-anchor="end"',narrow?10:12)
  }
  stages.forEach((s,i)=>{
    svg+=`<g transform="translate(${x(i)} ${bottom+(narrow?25:32)}) scale(${narrow?.72:1})">${embryo(i)}</g>`
    const name=narrow?['Unfert.','1-cell','2-cell','4-cell','8-cell','Morula','Blast.'][i]:s
    svg+=text(x(i),bottom+(narrow?54:71),name,'fill="#35474d" font-weight="500"',narrow?9:12)
  })
  data.forEach((line,j)=>{
    const color=colors[j]
    const offset=(j-(tracks.length-1)/2)*(narrow?1.5:3)
    const path='M'+line.map((p,i)=>x(i)+','+y(p.mean)).join(' L')
    if(data.length===1)svg+=`<path d="${path}V${bottom}H${left}Z" fill="url(#wash)"/>`
    svg+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="${data.length===1?2.9:2.3}" stroke-linejoin="round"/>`
    line.forEach(({mean,sd:dev,reps},i)=>{
      const a=x(i)+offset, b=y(mean+dev), c=y(mean-dev), w=narrow?3:5
      if(sd)svg+=`<path d="M${a} ${b}V${c} M${a-w} ${b}h${2*w} M${a-w} ${c}h${2*w}" stroke="${color}" stroke-width="1.45" opacity=".85"/>`
      svg+=`<circle cx="${x(i)}" cy="${y(mean)}" r="${narrow?4:5.5}" fill="${color}" stroke="white" stroke-width="1.8"/>`
      if(dots)reps.forEach((v,k)=>{
        if(v!==null) svg+=`<circle cx="${a+(k-1.5)*(narrow?5:8)}" cy="${y(v)}" r="2.8" fill="${color}" stroke="white" opacity=".8"/>`
      })
    })
  })
  return {svg:svg+'</g></svg>',data,x,top,bottom}
}

export function draw(target,state){
  const {svg,data,x,top,bottom}=plot(state,target.clientWidth)
  target.innerHTML=svg+'<div class="guide" hidden></div><div class="tooltip" hidden></div>'
  const guide=target.querySelector('.guide'), tip=target.querySelector('.tooltip')
  stages.forEach((stage,i)=>{
    const b=document.createElement('button')
    const dx=x(1)-x(0)
    const left=Math.max(0,x(i)-dx/2),right=Math.min(target.clientWidth,x(i)+dx/2)
    b.style.cssText=`left:${left}px;width:${right-left}px`
    b.className='hit'
    const content=data.map((line,j)=>{
      const d=line[i], t=state.tracks[j]
      return `<div><strong style="color:${colors[j]}">${esc(t.label)}</strong> ${d.mean.toFixed(3)} ± ${d.sd.toFixed(3)} <small>n=${d.reps.filter(v=>v!=null).length}</small></div>`
    }).join('')
    b.setAttribute('aria-label',stage+' '+content.replace(/<[^>]+>/g,''))
    b.onpointerenter=b.onfocus=b.onclick=()=>{
      tip.innerHTML='<b>'+stage+' · '+(state.z?'Z-score':'Log₁₀')+' ± SD</b>'+content
      tip.hidden=guide.hidden=false
      guide.style.cssText=`top:${top}px;left:${x(i)}px;height:${bottom-top}px`
      tip.style.left=Math.max(0,Math.min(target.clientWidth-tip.offsetWidth,x(i)+(i>3?-tip.offsetWidth-12:12)))+'px'
    }
    b.onpointerleave=b.onblur=()=>tip.hidden=guide.hidden=true
    target.append(b)
  })
}
export async function save(state,type){
  const {tracks}=state
  const name='KoDB-'+tracks.map(t=>t.label).join('-')
  let file
  if(type==='csv'){
    const lines=[['probe','symbol','assignment','stage','mean_log10','sd_log10','z','raw_1','raw_2','raw_3','raw_4','ss_factor','ss_error','ss_total','df_factor','df_error','var_factor','var_error','F','p','BH_FDR','GeneID','MGI','RefSeq','legacy_GenBank']]
    for(const t of tracks) {
      const [a,b,d,f,p,q]=t.stats
      stages.forEach((s,i)=>lines.push([t.id,t.symbol,t.basis,s,t.means[i],t.sd[i],t.z[i],...t.raw.slice(4*i,4*i+4),a,b,a+b,6,d,a/6,b/d,f,p,q,t.gene,t.mgi,t.refs.join('|'),t.gb.join('|')]))
    }
    file=new Blob([lines.map(line=>line.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'})
  }else{
    file=new Blob([plot(state,1000,true).svg],{type:'image/svg+xml;charset=utf-8'})
    if(type==='png'){
      const img=new Image()
      img.src=URL.createObjectURL(file)
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=img.width*3
      canvas.height=img.height*3
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
      URL.revokeObjectURL(img.src)
      file=await new Promise(resolve=>canvas.toBlob(resolve))
    }
  }
  const link=document.createElement('a')
  link.download=name+'.'+type
  link.href=URL.createObjectURL(file)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
