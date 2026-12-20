// Draw a fixed landscape or a woven audio waveform. No animation or network calls.
const art = document.querySelector('.art svg')
function line(points, color, width=1, fill='none') {
  const p = document.createElementNS('http://www.w3.org/2000/svg','path')
  p.setAttribute('d', 'M'+points.join(' L'))
  p.setAttribute('stroke',color)
  p.setAttribute('stroke-width',width)
  p.setAttribute('fill',fill)
  art.append(p)
}
const {sin,cos,exp,PI}=Math
if(document.body.classList.contains('echo')){
  for(let i=0;i<120;i++){
    const t=i/120, a=t*PI*2, pts=[]
    for(let j=0;j<=360;j++){
      const u=j*PI/180
      const r=159+43*cos(3*u+a)+23*sin(2*u-a)+12*cos(5*u+a)
      pts.push([300+r*cos(u),278+r*sin(u)])
    }
    line(pts,'hsla('+(155+45*sin(a))+',90%,72%,.53)',.95)
  }
  for(let i=-6;i<=6;i++){
    const x=300+i*9,h=8+34*(1-Math.abs(i)/7)*(.66+.34*cos(i*2))
    line([[x,278-h],[x,278+h]],'#adffe1',4)
  }
}else{
  for(let i=0;i<8;i++){
    const pts=[]
    for(let x=-2;x<=602;x++){
      const y=285+36*i+42*sin(.009*x+i*.84)+22*cos(x*.015-i*.55)+5*sin(x*.046+i)+2*cos(x*.1)
      pts.push([x,y])
    }
    const color=['#ff9262','#ed6843','#ce503a','#923939','#622f3b','#413041','#29283b','#191f31'][i]
    line([...pts,[602,560],[-2,560]],color,1,color)
    for(let k=1;k<7;k++)line(pts.map(([x,y])=>[x,y+k*5+sin(x*.032+k)*2]),'#ffdab440',.75)
  }
}
