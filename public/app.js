import {init,rows,byProbe,bySymbol,detail,search,similar,patterns,patternRows,colors,stages} from './data.js?v=3'
import {draw,esc,save,spark,plot} from './plot.js?v=3'
import {icon} from './icons.js?v=2'

const $=q=>document.querySelector(q)
const main=$('main'), query=$('#query'), matches=$('#matches')
const link=(title,url)=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(title)} ${icon('external')}</a>`
const number=v=>v<.001?v.toExponential(3):v.toFixed(4)
const label=t=>esc(t.label)
const select=(r,txt=label(r))=>`<button class="select" data-pick="${r.i}">${txt}</button>`
const plus=r=>`<button class="add" data-add="${r.i}" title="Overlay ${label(r)}" aria-label="Overlay ${label(r)} on chart">${icon('plus')}</button>`
const heading=(name,title)=>`<h2>${icon(name)}${title}</h2>`
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
let state, active, options=[], cursor=0, comparing=false, timer, generation=0
const observer=new ResizeObserver(()=>{if($('#plot')) draw($('#plot'),state)})
function notice(msg){
  clearTimeout(timer)
  $('#status').textContent=msg
  timer=setTimeout(()=>$('#status').textContent='',3500)
}
const lookup=q=>byProbe.get(q.toUpperCase())||bySymbol.get(q.toLowerCase())?.[0]||search(q)[0]?.row
function readURL(){
  const p=new URLSearchParams(location.search)
  const names=(p.get('probes')||p.get('genes')||'Tent4a').split(',').slice(0,6)
  const tracks=[...new Set(names.filter(Boolean).map(lookup).filter(Boolean))]
  const index=byProbe.get(p.get('active'))
  state={tracks,index:tracks.includes(index)?tracks.indexOf(index):0,z:p.get('scale')==='z',
    bars:p.get('chart')==='bars',sd:p.get('sd')!=='0',dots:p.get('replicates')==='1',view:p.get('view')||'gene',
    pattern:['0','1','2','3'].includes(p.get('pattern'))?+p.get('pattern'):0,
    sort:p.get('sort')==='range'?'range':'f',similar:p.get('similar')||'',
    page:Math.max(0,parseInt(p.get('page'))||0), alias:p.get('alias')||''}
  if(!state.alias && tracks.length===1)state.alias=tracks[0].aliases.find(a=>a.toLowerCase()===names[0].toLowerCase())||''
  if(tracks.length && names.some(n=>!lookup(n)))notice('Some requested probes could not be found.')
  if(!tracks.length){
    tracks.push(bySymbol.get('tent4a')[0])
    state.view='missing'
  }
  render()
}
function navigate(changes={},scroll=false){
  Object.assign(state,changes)
  const s=state,p=new URLSearchParams()
  p.set('genes',s.tracks.map(r=>r.label).join(','))
  p.set('probes',s.tracks.map(r=>r.id).join(','))
  p.set('active',s.tracks[s.index].id)
  p.set('scale',s.z?'z':'log')
  if(s.bars)p.set('chart','bars')
  if(!s.sd)p.set('sd','0')
  if(s.dots)p.set('replicates','1')
  if(s.view!=='gene')p.set('view',s.view)
  if(s.view==='patterns'){p.set('pattern',s.pattern);p.set('sort',s.sort)}
  if(s.view==='gene' && s.similar)p.set('similar',s.similar)
  if(s.page)p.set('page',s.page)
  if(s.alias)p.set('alias',s.alias)
  history.pushState(null,'','?'+p.toString().replaceAll('%2C',','))
  render()
  if(scroll)window.scrollTo(0,0)
}
function pick(row,add=false,alias=''){
  if(!row)return
  const tracks=add?[...state.tracks]:[]
  if(!tracks.includes(row)){
    if(tracks.length===6)return notice('Remove a track to compare another probe. The chart holds six.')
    tracks.push(row)
  }
  navigate({tracks,bars:!add&&state.bars,index:add?state.index:0,alias:add?state.alias:alias,view:'gene',similar:'',page:0},true)
}
function geneCard(r){
  const {tracks,index,alias}=state
  const probes=bySymbol.get(r.key)||[r]
  return `<section class="card expression">
    <div class="genehead"><div>
      <div class="title"><h1>${label(r)}</h1>${r.symbol?`<code>${r.id}</code>`:''}</div>
      <div class="name">${esc(r.name||r.basis+' probe')}</div>
      ${r.aliases.includes(alias)?`<div class="hint">Matched via alias “${esc(alias)}” → ${label(r)}</div>`:''}
    </div>
    <div class="actions">
     <button class="primary" data-compare>${icon('plus')}Compare</button>
     <button class="btn square" data-copy title="Copy link" aria-label="Copy link">${icon('link')}</button>
     <button class="btn square" data-print aria-label="Print or save PDF" title="Print / Save PDF">${icon('print')}</button>
     <div class="exports"><button class="btn" data-exports aria-expanded="false">${icon('download')}Export${icon('down')}</button>
      <div class="menu" hidden>${[state.bars?'CSV replicates':'CSV data','SVG chart','PNG chart (3×)'].map(x=>`<button data-file="${x.slice(0,3).toLowerCase()}">${x}</button>`).join('')}<button data-print>Print / Save PDF</button><button data-both>Print both pages</button></div>
     </div>
    </div></div>
    ${tracks.length>1?`<div class="tracks">${tracks.map((t,i)=>`<div class="track ${i===index?'active':''}" style="--color:${colors[i]}"><button data-track="${i}" title="${t.id}"><b></b>${label(t)}${tracks.filter(v=>v.label===t.label).length>1?' '+t.id:''}</button><button data-remove="${i}" aria-label="Remove ${label(t)}">${icon('close')}</button></div>`).join('')}</div>`:''}
    ${probes.length>1?`<div class="probes">Probes ${probes.map(t=>`<button class="${t===r?'on':''}" data-probe="${t.i}">${t.id}</button>`).join('')}${probes.some(p=>!tracks.includes(p))?'<button data-all>Compare probes</button>':''}</div>`:''}
    <div class="control">
      <div class="seg" role="group" aria-label="Chart view">
        <button data-scale="log" aria-pressed="${!state.bars&&!state.z}">Log intensity</button>
        <button data-scale="z" aria-pressed="${!state.bars&&state.z}">Z-score</button>
        <button data-scale="bars" aria-pressed="${state.bars}">${icon('bars')}Replicate bars</button>
      </div>
      ${state.bars?`<span class="bar-note">${tracks.length>1?'Selected probe only · ':''}${r.raw.filter(v=>v!==null).length} of 28 readings</span>`:`
      <label><input type="checkbox" data-toggle="sd" ${state.sd?'checked':''}> SD bars</label>
      <label><input type="checkbox" data-toggle="dots" ${state.dots?'checked':''}> Replicate dots</label>`}
    </div>
    <div id="plot"></div>
    ${state.bars?`<div class="bar-caption">Each bar shows one log₁₀ intensity. The axis starts at the first labeled tick.${r.raw.includes(null)?' A dash marks a missing reading.':''}</div>`:''}
    <div class="printonly summary-caption">${state.z?'Z-score':'Log₁₀ intensity'}${state.sd?' ± SD':''} · ${tracks.map(t=>[label(t),t.id].join(' ')).join(' · ')}</div>
  </section>`
}
function info(r){
  const ref=r.refs.filter(a=>a.startsWith('NM_')).at(-1)||r.refs[0]
  const references=[['Aliases',r.aliases.join(', ')],['RefSeq',ref],['MGI ID',r.mgi],['Gene ID',r.gene],
    ['Candidates',r.candidates.join(', ')],['Platform label',!r.symbol&&r.legacy],['Clone',!r.symbol&&r.clone]]
  return `<section class="card info">${heading('dna','Gene details')}
    <dl>${references.filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <details><summary>Probe annotation</summary>
      <p>${['60/60','59/60'].includes(r.basis)?r.basis+' bases match RefSeq.':r.basis+'.'} ${!r.symbol?'No unique gene assignment.':''}</p>
      ${r.refs.length?`<p>RefSeq · ${esc(r.refs.join(', '))}</p>`:''}
      ${r.gb.length?`<p>Historical GenBank · ${esc(r.gb.join(', '))}. These platform annotations can conflict with sequence matches.</p>`:''}
      ${r.legacy?`<p>Original symbol · ${esc(r.legacy)}</p>`:''}
    </details>
    ${r.symbol?`<div class="links">${link('NCBI Gene','https://www.ncbi.nlm.nih.gov/gene/'+r.gene)}${r.mgi?link('MGI','https://www.informatics.jax.org/marker/'+r.mgi):''}${link('DBTMEE','https://dbtmee.hgc.jp/gene_card.php?id='+encodeURIComponent(r.symbol))}</div>`:''}
  </section>`
}
function dataSource(r){
  const i=r.raw.findIndex(v=>v!==null)
  return `<section class="card source">
    ${heading('database','Source of the readings')}
    <p>These intensities come from the ExAtlas export of the NIA Mouse 22K study by Hamatani et al. (2004). Each group follows the original sample order.</p>
    <p><b>${stages[Math.floor(i/4)]} · Rep ${i%4+1}</b><br>log₁₀(${r.raw[i]}) = ${Math.log10(r.raw[i]).toFixed(4)}</p>
    <div class="links">${link('Study · GSE936','https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE936')}${link('Array · GPL870','https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GPL870')}</div>
  </section>`
}
function related(r){
  const hits=similar(r).filter(v=>v.row.symbol&&v.row.key!==r.key)
  const preview=[]
  for (const hit of hits){
    if(!preview.some(v=>v.row.key===hit.row.key))preview.push(hit)
    if(preview.length===3)break
  }
  return `<section class="card related">${heading('wave','Similar trajectories')}
   ${preview.map(({row,r})=>`<div class="hitrow">${select(row)}${spark(row.z)}<span>r = ${r.toFixed(3)}</span>${plus(row)}</div>`).join('')||'<p>No other mapped genes above r = 0.9.</p>'}
   <button class="more" data-related="positive">Find similar trajectories ${icon('right')}</button>
  </section>`
}
function stats(t){
  const [a,b,d,f,p,q]=t.stats
  const missing=t.raw.includes(null)
  const table=(head,body)=>`<div class="scroll"><table><thead><tr>${head.map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${body.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  return `<div class="stats">
    <section class="card">${heading('table','Stage summary')}
      ${table(['Stage','Log₁₀ mean','SD','n'],stages.map((s,i)=>[s,t.means[i].toFixed(4),t.sd[i].toFixed(4),t.raw.slice(i*4,i*4+4).filter(v=>v!=null).length]))}
      ${missing?'<p>Missing readings excluded.</p>':''}
    </section>
    <section class="card">${heading('stats','One-way ANOVA')}
      ${table(['Source','Sum of squares','df','Variance','F','P','FDR'],[
        ['Stage',number(a),6,number(a/6),number(f),number(p),number(q)],
        ['Error',number(b),d,number(b/d),'—','—','—'],
        ['Total',number(a+b),6+d,'—','—','—','—']])}
      <p>Statistics for <b>${label(t)}</b> · ${t.id}. Calculated from log₁₀ intensities with Benjamini–Hochberg correction across all 21,910 probes.</p>
      <button data-view="about" class="more">Data &amp; methods ${icon('right')}</button>
    </section>
  </div>`
}
function browse(){
  const sim=state.view==='gene', negative=state.similar==='negative'
  const list=sim?similar(active,negative):patternRows(state.pattern,state.sort)
  const pages=Math.max(1,Math.ceil(list.length/30)), page=Math.min(pages-1,state.page)
  const tabs=sim?['Co-expressed','Anti-correlated']:patterns.map(p=>p[0])
  return `<section class="card browse">
    <div class="flex"><h2>${sim?'Similar trajectories · '+label(active):'Developmental patterns'}</h2><button data-view="gene" class="btn">${icon('close')} Close</button></div>
    <div class="tabs">${tabs.map((s,i)=>`<button aria-pressed="${i===(sim?+negative:state.pattern)}" ${sim?'data-related="'+(i?'negative':'positive')+'"':'data-pattern="'+i+'"'}>${s}</button>`).join('')}</div>
    <p>${sim?'Pearson correlation across seven stage means · '+(negative?'r < −0.9':'r > 0.9'):patterns[state.pattern][1]+' These filters describe expression shapes only.'}</p>
    <div class="flex"><strong>${list.length.toLocaleString('en-US')} probes</strong>${sim?'':`<label>Sort by <select id="sort"><option value="f">F-statistic</option><option value="range" ${state.sort==='range'?'selected':''}>Fold change</option></select></label>`}</div>
    <div class="scroll"><table><thead><tr><th>Gene / probe</th><th>Profile</th><th>${sim?'Pearson r':'Max / min'}</th><th>F</th><th>FDR</th><th>Overlay</th></tr></thead>
    <tbody>${list.slice(page*30,page*30+30).map(hit=>{
      const r=sim?hit.row:hit
      return `<tr><td>${select(r)} ${r.symbol?r.id:'· '+r.basis}</td><td>${spark(r.z,negative?colors[1]:colors[0])}</td><td>${sim?hit.r.toFixed(4):(10**r.range).toFixed(2)+'×'}</td><td>${r.f.toFixed(2)}</td><td>${number(r.q)}</td><td>${plus(r)}</td></tr>`
    }).join('')}</tbody></table></div>
    <div class="flex"><button class="btn" data-page="${page-1}" ${page?'':'disabled'}>Previous</button>Page ${page+1} of ${pages}<button class="btn" data-page="${page+1}" ${page+1<pages?'':'disabled'}>Next</button></div>
  </section>`
}
function about(){
  return `<article class="card about">
   <div class="flex"><h1>About KoDB</h1><button class="btn" data-view="gene">Back to explorer</button></div>
   <h2>Mouse preimplantation development</h2>
   <p>Explore seven stages of mouse development from an unfertilized egg to a blastocyst. Search by a gene symbol, an older name such as Pols, a description, a RefSeq or GenBank accession, an MGI ID or a probe ID. Use Compare to overlay up to six probes. Select a track to see its gene details and statistics.</p>
   <p>The ExAtlas export includes 28 samples from the NIA Mouse 22K array. The full GEO series also includes other experiments. Hamatani T, Carter MG, Sharov AA &amp; Ko MSH (2004). <em>Dynamics of global gene expression changes during mouse preimplantation development.</em> Developmental Cell 6, 117–131.</p>
   <div class="links">${link('Paper','https://pubmed.ncbi.nlm.nih.gov/14723852/')}${link('GSE936','https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE936')}${link('GPL870','https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GPL870')}${link('Source code','https://github.com/mhrtly/KoDB')}</div>
   <h2>How probes were identified</h2>
   <p>Of 21,910 probes, ${rows.filter(r=>r.symbol).length.toLocaleString('en-US')} map to ${bySymbol.size.toLocaleString('en-US')} genes. The probe annotation shows the evidence. A 60/60 or 59/60 match means the probe sequence matched a mouse GRCm39 RefSeq transcript exactly or with one mismatch, with a single identified gene across the hits. Annotation-only matches use historical records. RefSeq IDs include transcripts of the gene and do not establish isoform specificity.</p>
   <p>Probes with multiple candidates or insufficient evidence retain their original IDs. Historic GenBank references and gene labels can disagree with current assignments. Check the probe annotation before interpreting a result. Names and aliases come from NCBI Gene and MGI.</p>
   <h2>How values were calculated</h2>
   <p>KoDB calculates stage means and sample standard deviations after log₁₀ transformation of each positive intensity. Four readings were supplied per stage. Fourteen −9999 entries were treated as missing. No further normalization was applied. One-way ANOVA tests for a difference among the seven stage means. FDR is the Benjamini–Hochberg adjusted P value. The export contained no legacy statistics, and the original NIA error model may give different results.</p>
   <p><b>Replicate bars</b> shows the individual readings for the selected probe in the same order as the NIA printout. Each row displays the base-10 logarithm of one ExAtlas intensity to four decimal places. The horizontal scale adjusts to the probe. A dash indicates a missing reading. Export the readings as CSV for full precision, or choose Print both pages for the summary and replicate sheet.</p>
   <p>Z-scores center each profile on its seven-stage mean and divide by the population SD of those means. Bars and replicate dots use the same transformation. Tables always show log₁₀ statistics. Pearson correlations describe similarity of seven means, including for unassigned probes. The pattern filters use ratios of geometric means and are exploratory.</p>
  </article>`
}
async function render(){
  closeSearch()
  const ticket=++generation
  observer.disconnect()
  active=state.tracks[state.index]
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.view===state.view?'page':'false'))
  document.title=(state.view==='gene'?active.label:state.view==='patterns'?'Browse patterns':'About')+' · KoDB'
  if(state.view==='about'){main.innerHTML=about();return}
  if(state.view==='patterns'){main.innerHTML=browse();return}
  if(state.view==='missing'){
    main.innerHTML='<div class="message">No matching probe in this link. Try searching above.</div>'
    return
  }
  try{
    await Promise.all(state.tracks.map(detail))
    if(generation!==ticket)return
    main.innerHTML=`<div class="workspace">${geneCard(active)}<aside>${info(active)}${state.bars?dataSource(active):''}${related(active)}</aside></div>${state.similar?browse():''}${stats(active)}`
    const anova=$('.stats section:last-child table')
    const mobile=document.createElement('table')
    mobile.className='mobile-anova'
    for(let i=0;i<anova.rows[0].cells.length;i++){
      const tr=mobile.insertRow()
      for(const row of anova.rows)tr.append(row.cells[i].cloneNode(true))
    }
    anova.after(mobile)
    observer.observe($('#plot'))
    draw($('#plot'),state)
  }catch(e){if(generation===ticket) failure(e)}
}
function failure(e){
  console.error(e)
  main.innerHTML='<div class="message">Could not load atlas data. <button class="btn" data-retry>Retry</button></div>'
}
const placeholder=query.placeholder
function closeSearch(){
  matches.hidden=true
  query.setAttribute('aria-expanded','false')
  query.removeAttribute('aria-activedescendant')
  query.value=''
  query.placeholder=placeholder
  comparing=false
  options=[]
}
function highlight(){
  Array.from(matches.children).forEach((b,i)=>b.setAttribute('aria-selected',i===cursor))
  if(options.length){
    query.setAttribute('aria-activedescendant','opt'+cursor)
    matches.children[cursor].scrollIntoView({block:'nearest'})
  }
}
function suggest(){
  const q=query.value.trim()
  cursor=0
  options=q?search(q):['Tent4a','Nanog','Pou5f1','Dppa3','Cdx2'].map(key=>({row:lookup(key)}))
  query.setAttribute('aria-expanded','true')
  matches.hidden=false
  matches.innerHTML=options.map(({row:r,alias,other},i)=>{
    const hint=alias?'Matched via alias “'+alias+'” → '+r.symbol:
      [other,r.name||r.basis,r.symbol?r.id:r.candidates.slice(0,3).join(', ')].filter(Boolean).join(' · ')
    return `<button role="option" tabindex="-1" id="opt${i}" data-option="${i}"><span><b>${label(r)}</b><small>${esc(hint)}</small></span>${spark(r.z)}${comparing?icon('plus'):''}</button>`
  }).join('')||'<div class="empty">No matches. Try another symbol or probe ID.</div>'
  highlight()
}
function choose(i){
  const option=options[i]
  if(!option)return
  query.blur()
  pick(option.row,comparing,option.alias)
  closeSearch()
}
query.oninput=query.onfocus=suggest
query.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();choose(cursor)}
  if(['ArrowDown','ArrowUp'].includes(e.key)&&options.length){
    e.preventDefault()
    cursor=(cursor+(e.key==='ArrowUp'?-1:1)+options.length)%options.length
    highlight()
  }
}
function closeMenu(){
  if($('.menu')){$('.menu').hidden=true;$('[data-exports]').setAttribute('aria-expanded','false')}
}
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&document.activeElement!==query&&!query.disabled){e.preventDefault();query.focus()}
  if(e.key==='Escape'){query.blur();closeSearch();closeMenu()}
})
document.addEventListener('focusin',e=>{if(!e.target.closest('#lookup'))closeSearch()})
document.addEventListener('change',e=>{
  const k=e.target.dataset.toggle
  if(k)navigate({[k]:e.target.checked})
  if(e.target.id==='sort')navigate({sort:e.target.value,page:0})
})
document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!e.target.closest('#lookup'))closeSearch()
  if(!b?.hasAttribute('data-exports'))closeMenu()
  if(!b)return
  const d=b.dataset
  if('retry' in d)return location.reload()
  if(!state)return
  if('option' in d)return choose(+d.option)
  if('compare' in d){
    if(state.tracks.length>=6)return notice('Remove a track before adding another.')
    comparing=true
    query.placeholder='Add a gene or probe to the chart…'
    query.focus()
    return
  }
  if('exports' in d){
    $('.menu').hidden=!$('.menu').hidden
    b.setAttribute('aria-expanded',!$('.menu').hidden)
  }
  if('copy' in d){
    try{await navigator.clipboard.writeText(location.href);notice('Link copied')}
    catch{notice('Copy the address from your browser to share this view.')}
  }
  if('print' in d)window.print()
  if('both' in d){
    document.body.classList.add('print-both')
    window.print()
  }
  if(d.file)try{await save(state,d.file)}catch{notice('Export failed. Try again in a current browser.')}
  if(d.view)navigate({view:d.view,similar:'',page:0},true)
  if(d.scale)navigate({bars:d.scale==='bars',z:d.scale==='bars'?state.z:d.scale==='z'})
  if('pick'in d)pick(rows[d.pick])
  if('add'in d)pick(rows[d.add],true)
  if('track'in d)navigate({index:+d.track,alias:'',page:0})
  if('remove'in d){
    const tracks=state.tracks.filter((_,i)=>i!==+d.remove)
    navigate({tracks,index:Math.max(tracks.indexOf(active),0),alias:'',page:0})
  }
  if('probe'in d){
    const tracks=state.tracks.slice(), r=rows[d.probe]
    if(!tracks.includes(r))tracks[state.index]=r
    navigate({tracks,index:tracks.indexOf(r),alias:'',page:0})
  }
  if('all'in d){
    const tracks=[...new Set([...state.tracks,...bySymbol.get(active.key)])]
    if(tracks.length>6)notice('Showing the first six tracks. Select any probe to switch.')
    navigate({tracks:tracks.slice(0,6),bars:false})
  }
  if('pattern'in d)navigate({pattern:+d.pattern,page:0})
  if(d.related||'page'in d){
    navigate(d.related?{similar:d.related,page:0}:{page:+d.page})
    requestAnimationFrame(()=>$('.browse')?.scrollIntoView({block:'start'}))
  }
})
window.onbeforeprint=()=>{
  if(!$('#plot'))return
  observer.disconnect()
  const both=document.body.classList.contains('print-both')
  const bars=state.bars&&!both
  document.body.classList.toggle('print-bars',bars)
  $('#plot').innerHTML=plot({...state,bars},760).svg
  if(both){
    const second=document.createElement('section')
    second.id='replicate-sheet'
    second.innerHTML=plot({...state,bars:true},760,true).svg+
      '<p>Hamatani et al. (2004) · Developmental Cell 6, 117–131 · ExAtlas · GSE936 · Log₁₀ intensity</p>'
    document.body.append(second)
  }
}
window.onafterprint=()=>{
  document.body.classList.remove('print-bars','print-both')
  $('#replicate-sheet')?.remove()
  if($('#plot')){draw($('#plot'),state);observer.observe($('#plot'))}
}
init().then(()=>{
  query.disabled=false
  window.onpopstate=readURL
  readURL()
}).catch(failure)
