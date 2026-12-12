export const stages = ['Unfertilized','1-cell','2-cell','4-cell','8-cell','Morula','Blastocyst']
export const colors = ['#007f79','#ce5b17','#4264bd','#b9487f','#897322','#64439d']
export const byProbe = new Map(), bySymbol = new Map(), rows = []
const chunks = new Map()
let profiles
async function load(file,binary=false) {
  const url='data/'+file+'.gz'
  // Retry a failed transfer or truncated gzip once without the browser cache.
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetch(url,{cache:attempt?'reload':'default'})
      if(!response.ok)throw Error(url+' returned '+response.status)
      // Some static hosts decompress .gz resources before passing them to fetch.
      const bytes=new Uint8Array(await response.arrayBuffer())
      if(bytes[0]!==31||bytes[1]!==139){
        return binary?bytes.buffer:JSON.parse(new TextDecoder().decode(bytes))
      }
      const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))
      const decoded=new Response(stream)
      return await (binary?decoded.arrayBuffer():decoded.json())
    }catch(error){
      if(attempt)throw error
      await new Promise(resolve=>setTimeout(resolve,300))
    }
  }
}
export async function init(){
  const [meta,bin] = await Promise.all([load('index'),load('profiles',true)])
  profiles = new Float32Array(bin)
  if (profiles.length!==meta.length*10) throw Error('Mismatched data')
  meta.forEach(([id,symbol,name,aliases,refs,gb,mgi,gene,basis,legacy,clone,candidates],i)=>{
    const key = symbol.toLowerCase()
    const row = {id,symbol,name,aliases,refs,gb,mgi,gene,basis,legacy,clone,candidates,i,key,
      label:symbol||id, z:profiles.subarray(i*10,i*10+7), f:profiles[i*10+7],
      q:profiles[i*10+8],range:profiles[i*10+9],
      terms:[id,...aliases,...refs,...gb,mgi,gene,legacy,clone,...candidates].join('|').toLowerCase(),
      desc:name.toLowerCase()}
    rows.push(row)
    byProbe.set(id,row)
    if(key){
      if(!bySymbol.has(key)) bySymbol.set(key,[])
      bySymbol.get(key).push(row)
    }
  })
}
export async function detail(row){
  const chunk = row.i >> 8
  if(!chunks.has(chunk)) chunks.set(chunk,load(chunk).catch(err=>{chunks.delete(chunk);throw err}))
  const [means,sd,stats,raw] = (await chunks.get(chunk))[row.i%256]
  Object.assign(row,{means,sd,stats,raw})
}
export function search(value){
  const q = value.trim().toLowerCase().replace(/^([a-z]{1,5}_?\d+)\.\d+$/,'$1')
  if(!q) return []
  const result = Array.from({length:7},()=>[]), start='|'+q, exact=start+'|'
  for (const r of rows){
    let rank
    if (r.key===q) rank=0
    else if (r.terms.includes(q)){
      const t='|'+r.terms+'|'
      rank=t.includes(exact)?1:r.key.startsWith(q)?2:t.includes(start)?3:5
    } else if (r.key.startsWith(q)) rank=2
    else if (r.key.includes(q)) rank=4
    else if (r.desc.includes(q)) rank=6
    else continue
    if(result[rank].length<60) result[rank].push(r)
  }
  return result.flat().slice(0,60).map(row=>{
    const alias = row.aliases.find(a=>a.toLowerCase()===q)
    const other = [...row.refs,...row.gb,row.mgi,row.clone,row.legacy,...row.candidates]
      .find(a=>a.toLowerCase().startsWith(q))
    return {row,alias,other}
  })
}
export function similar(row,negative=false){
  const out=[], a=row.z
  for(let i=0,j=0;i<rows.length;i++,j+=10){
    if(row.i===i)continue
    let dot=0
    for(let k=0;k<7;k++) dot+=a[k]*profiles[j+k]
    const r=Math.min(1,Math.max(-1,dot/7))
    if(negative?r<-.9:r>.9)out.push({row:rows[i],r})
  }
  return out.sort((a,b)=>negative?a.r-b.r:b.r-a.r)
}
export const patterns = [
  ['Maternal clearance','Both early means exceed both 2- and 4-cell means by at least twofold.',
    ([a,b,c,d],scale)=>(Math.min(a,b)-Math.max(c,d))*scale>=Math.log10(2)],
  ['Zygotic activation','A 2- or 4-cell peak at least twice the higher of the two early means.',
    ([a,b,c,d],scale,peak)=>[2,3].includes(peak)&&(Math.max(c,d)-Math.max(a,b))*scale>=Math.log10(2)],
  ['Late activation','A morula or blastocyst peak at least twice the highest mean through the 4-cell stage.',
    ([a,b,c,d,e,f,g],scale,peak)=>peak>=5&&(Math.max(f,g)-Math.max(a,b,c,d))*scale>=Math.log10(2)],
  ['Highly significant','All probes with a Benjamini–Hochberg FDR below 0.01.',()=>true]
]
export function patternRows(pattern,sort){
  return rows.filter(r=>{
    const max = Math.max(...r.z)
    return (pattern!==3||r.q<.01) && patterns[pattern][2](r.z,r.range/(max-Math.min(...r.z)),r.z.indexOf(max))
  }).sort((a,b)=>b[sort]-a[sort])
}
