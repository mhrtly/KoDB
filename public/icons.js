const paths = {
  bars:'M3 3v18M6 5h15v2H6zM6 11h9v2H6zM6 17h12v2H6z',
  chart:'M3 3v18h18M6 15l5-6 4 3 6-8',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.2',
  database:'M3 6a9 3.5 0 1 0 18 0A9 3.5 0 1 0 3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  plus:'M12 5v14M5 12h14', close:'M6 6l12 12M18 6L6 18',
  external:'M14 4h6v6m0-6L10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
  link:'M10 14a4 4 0 0 0 6 0l4-4a4.25 4.25 0 1 0-6-6l-2 2M14 10a4 4 0 0 0-6 0l-4 4a4.25 4.25 0 1 0 6 6l2-2',
  print:'M6 8V3h12v5M6 17H3V9q0-1 1-1h16q1 0 1 1v8h-3M6 14h12v7H6zM17.5 11h.5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  down:'M6 9l6 6 6-6', right:'M4 12h16m-6-6 6 6-6 6',
  dna:'M4 3c0 10 16 8 16 18M20 3C20 13 4 11 4 21M6 7h12M6 17h12M4 3h16M4 21h16',
  wave:'M2 13h5l3-9 4 16 3-10 2 3h3',
  table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  stats:'M4 20v-7m5 7V5m6 15V9m5 11V3'
}
export const icon = k => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`

// Schematic developmental landmarks, drawn directly into the exported SVG.
export function embryo(i) {
  const circle = (x,y,r,fill,stroke='none',width=.85) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
  const cell = (x,y,r,j) => circle(x,y,r,j%2?'#dcecea':'#e5f1ef','#51837e')+
    circle(x-r*.12,y-r*.09,r*.35,'#92bcb6','#64988f',.55)
  let art = circle(0,0,17.5,'#f6fbfa','#648f8b',1.1)
  if(i===0) art+=cell(0,0,13.4,0)+circle(10,-11,1.8,'#84aba6')
  if(i===1) art+=circle(0,0,13.4,'#e0efec','#51837e')+cell(-4,-1,4.2,0)+cell(4,1,4.2,1)+circle(10,-11,1.8,'#84aba6')
  if(i===2) art+='<ellipse cx="-7" cy="0" rx="7" ry="12.2" fill="#e5f1ef" stroke="#51837e"/><ellipse cx="7" cy="0" rx="7" ry="12.2" fill="#dcecea" stroke="#51837e"/>'+circle(-7,-1,3,'#8fbab4')+circle(7,1,3,'#8fbab4')
  const ring = (n,r,size,phase) => Array.from({length:n},(_,j)=>cell(r*Math.cos(j*2*Math.PI/n+phase),r*Math.sin(j*2*Math.PI/n+phase),size,j)).join('')
  if(i===3) art+=ring(4,8.4,6.6,.72)
  if(i===4) art+=ring(7,10.2,4.9,.25)+cell(0,0,5.7,1)
  if(i===5) art+=ring(11,11.7,3.75,.28)+ring(6,6.2,3.55,.08)+cell(0,0,3.65,0)
  if(i===6) art+=circle(0,0,13,'#e9f5f3')+ring(16,13,2.95,0)+[[-7,5],[-3,8],[-8,0],[-4,3],[1,7]].map(([x,y],j)=>cell(x,y,3,j)).join('')
  return art
}
