/* HA Particle Smile — one visual identity for the header and the floating marks. */
(()=>{
  const lime='#d4ff4f',ink='#10120f';
  const clamp=v=>Math.max(0,Math.min(1,v));
  const ease=v=>{v=clamp(v);return v*v*(3-2*v)};
  // One complete circular dot matrix, including the face itself.
  const step=.153;
  const particles=[];
  for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){
    const x=i*step,y=j*step;
    if(Math.hypot(x,y)>.948)continue;
    const leftEye=i===-2&&(j===-3||j===-2);
    const rightEye=i===2&&(j===-3||j===-2);
    const smile=(Math.abs(i)===4&&j===1)||(Math.abs(i)===3&&j===2)||(Math.abs(i)===2&&j===3)||(Math.abs(i)<=1&&j===3);
    const closedEye=j===-2&&i>=1&&i<=3;
    particles.push({x,y,leftEye,rightEye,smile,closedEye});
  }
  function draw(ctx,x,y,r,angle=0,alpha=1,wink=0,assembly=1){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(r,r);ctx.globalAlpha=alpha;
    const gather=ease(assembly);
    const paths=[new Path2D(),new Path2D()];
    for(let k=0;k<particles.length;k++){
      const d=particles[k],dark=d.leftEye||d.smile||(wink>.55?d.closedEye:d.rightEye);
      const rr=.063*(.45+.55*gather);
      const path=paths[dark?1:0];
      path.moveTo(d.x+rr,d.y);path.arc(d.x,d.y,rr,0,Math.PI*2);
    }
    ctx.globalAlpha=alpha*gather;
    ctx.fillStyle=lime;ctx.fill(paths[0]);
    ctx.fillStyle=ink;ctx.fill(paths[1]);
    ctx.restore();
  }
  window.HAParticleSmile={draw};
  const badge=document.getElementById('brand-smile');
  if(!badge)return;
  const ctx=badge.getContext('2d');if(!ctx)return;
  const link=badge.closest('a');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let hover=false,focus=false,wink=0,start=performance.now(),frame=0;
  function paint(now){
    const w=badge.clientWidth||26,h=badge.clientHeight||26,d=Math.min(devicePixelRatio||1,3);
    if(badge.width!==Math.round(w*d)||badge.height!==Math.round(h*d)){badge.width=Math.round(w*d);badge.height=Math.round(h*d)}
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    const a=motion.matches?1:clamp((now-start)/680),target=hover||focus?1:0;
    wink=motion.matches?target:wink+(target-wink)*.24;
    draw(ctx,w*.5,h*.5,Math.min(w,h)*.47,0,1,wink,a);
    if(a<1||Math.abs(target-wink)>.005)frame=requestAnimationFrame(paint);else frame=0;
  }
  const refresh=()=>{if(!frame)frame=requestAnimationFrame(paint)};
  link.addEventListener('pointerenter',()=>{hover=true;refresh()});
  link.addEventListener('pointerleave',()=>{hover=false;refresh()});
  link.addEventListener('focus',()=>{focus=true;refresh()});
  link.addEventListener('blur',()=>{focus=false;refresh()});
  window.addEventListener('resize',refresh,{passive:true});motion.addEventListener?.('change',refresh);
  refresh();
})();
