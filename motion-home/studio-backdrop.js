(()=>{
  const layer=document.querySelector('#studio-backdrop');
  const ctx=layer.getContext('2d');
  const hero=document.querySelector('#home');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!ctx||motion.matches)return;
  let w=0,h=0,ratio=1,last=0,visible=true,px=0,py=0,sx=0,sy=0;
  const begun=performance.now();
  const clamp=n=>Math.max(0,Math.min(1,n));
  const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
  const lime='#d4ff4f', ink='#10120f';
  // Varied flight paths are confined to the negative space around the portrait.
  const faces=[
    {x:.17,y:.26,r:23,phase:.3,speed:.67,tilt:-.17},
    {x:.27,y:.53,r:11,phase:2.7,speed:.54,tilt:.12},
    {x:.12,y:.72,r:16,phase:4.9,speed:.61,tilt:-.24},
    {x:.81,y:.25,r:17,phase:1.8,speed:.58,tilt:.21},
    {x:.89,y:.49,r:12,phase:3.6,speed:.72,tilt:-.10},
    {x:.79,y:.72,r:24,phase:5.5,speed:.49,tilt:.14}
  ];
  function resize(){
    w=layer.clientWidth;h=layer.clientHeight;ratio=Math.min(1.75,devicePixelRatio||1);
    layer.width=Math.round(w*ratio);layer.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  new ResizeObserver(resize).observe(layer);resize();
  new IntersectionObserver(entries=>visible=entries[0].isIntersecting,{threshold:0}).observe(hero);
  hero.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){px=(e.clientX/innerWidth-.5)*2;py=(e.clientY/innerHeight-.5)*2}},{passive:true});
  hero.addEventListener('pointerleave',()=>{px=py=0});
  function signal(t,fade){
    const spacing=72, cols=Math.ceil(w/spacing), rows=Math.ceil(h/spacing),count=w<700?2:4;
    for(let i=0;i<count;i++){
      const phase=(t*.105+i*.37)%1,a=Math.sin(Math.PI*phase)**2*fade;
      const col=i%2===0?1:cols-2,row=2+(i*5)%Math.max(1,rows-3);
      const x=col*spacing,y=row*spacing,dir=i%2?1:-1;
      ctx.save();ctx.globalAlpha=a*.6;ctx.fillStyle=lime;
      const yy=y+dir*phase*spacing;
      ctx.beginPath();ctx.arc(x,yy,1.8,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=a*.28;ctx.strokeStyle=lime;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,yy-dir*12);ctx.lineTo(x,yy);ctx.stroke();ctx.restore();
    }
  }
  function tick(now){
    requestAnimationFrame(tick);
    if(!visible||document.hidden||motion.matches||now-last<30)return;last=now;
    if(!w||!h)return;
    ctx.clearRect(0,0,w,h);
    const progress=scrollY/Math.max(1,hero.offsetHeight-innerHeight),t=(now-begun)/1000;
    const fade=smooth((t-1.85)/1.3)*(1-smooth(progress/.19));
    if(fade<.002)return;
    sx+=(px-sx)*.08;sy+=(py-sy)*.08;
    const mobile=w<700;
    faces.forEach((f,i)=>{
      if(mobile&&[1,4].includes(i))return;
      const u=t*f.speed+f.phase;
      const x=mobile?(f.x<.5?.095:.905):f.x;
      const r=f.r*(mobile?.64:Math.min(1.15,w/1200));
      const driftX=Math.min(w*(mobile?.027:.039),43);
      const driftY=Math.min(h*.055,42);
      const xx=x*w+Math.sin(u*.76)*driftX+sx*9;
      const yy=f.y*h+Math.cos(u)*driftY+sy*7;
      const arrival=smooth((t-1.85-i*.14)/1.1);
      window.HAParticleSmile.draw(ctx,xx,yy,r*(.94+.06*Math.sin(u*.92)),f.tilt+.21*Math.sin(u*.7),fade*arrival*(i===1||i===4?.76:.95),Math.pow(Math.max(0,Math.sin(t*.55+i*2.3)),40),arrival);
    });
    signal(t,fade);
  }
  requestAnimationFrame(tick);
})();
