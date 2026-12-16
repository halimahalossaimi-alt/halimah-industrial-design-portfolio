(() => {
  const svg=document.getElementById('journey-guide');
  const image=document.querySelector('.about-photo img');
  const hero=document.querySelector('.hero'),about=document.querySelector('.about');
  const education=document.querySelector('.education'),timeline=document.querySelector('.timeline');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const intro=document.querySelector('.projects-head'), contact=document.querySelector('.contact');
  const titles=[...document.querySelectorAll('.project-info h3'),contact.querySelector('h2')];
  const phrase=intro.querySelector('h2 em');
  // Keep words intact at narrow widths and light each one in reading order.
  const words=phrase.textContent.trim().split(/\s+/);
  phrase.replaceChildren(...words.flatMap((word,i)=>{
    const span=document.createElement('span');span.className='charge-word';span.textContent=word;
    return i===0?[span]:[document.createTextNode(' '),span];
  }));
  const chargeWords=[...phrase.querySelectorAll('.charge-word')];
  const measureGlyph=(span,index)=>{
    const range=document.createRange();
    range.setStart(span.firstChild,index);range.setEnd(span.firstChild,index+1);
    const rect=range.getBoundingClientRect();
    return {left:rect.left,right:rect.right,y:scrollY+rect.top+rect.height*.48};
  };
  let chargeStart=0,chargeEnd=0;
  let strokes=[],nodes=[],holes=[],pending=false,gutter=0,projectRoute=null;
  const clamp=n=>Math.max(0,Math.min(1,n));
  // Real layout positions, unaffected by entrance transforms or sticky stages.
  const box=el=>{let x=0,y=0,a=el;while(a){x+=a.offsetLeft;y+=a.offsetTop;a=a.offsetParent;}return {x,y,w:el.offsetWidth,h:el.offsetHeight}};
  const path=(points,from,to)=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg','path');
    e.setAttribute('d',points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '));
    svg.append(e);
    const len=e.getTotalLength(); if(!len)return;
    e.style.strokeDasharray=len+' '+len;
    strokes.push({e,len,from,to:Math.max(from+1,to)});return e;
  };
  function build(){
    const W=document.documentElement.clientWidth, a=box(about), h=box(hero), img=box(image), ed=box(education), tl=box(timeline);
    let w=img.w, ht=img.h;
    if(image.naturalWidth&&image.naturalHeight){let scale=Math.min(w/image.naturalWidth,ht/image.naturalHeight);w=image.naturalWidth*scale;ht=image.naturalHeight*scale}
    const pad=3, left=img.x+(img.w-w)/2-pad,right=img.x+(img.w+w)/2+pad,top=img.y+(img.h-ht)/2-pad,bottom=img.y+(img.h+ht)/2+pad,mid=(left+right)/2;
    gutter=Math.max(11,W*.035); const entryY=Math.min(a.y-28,top-35), heroEnd=h.y+h.h, exitY=bottom+35;
    const joinY=W<=700?tl.y:ed.y+28;
    const timelineX=tl.x;
    svg.setAttribute('width',W);const ct=box(contact), ctTitle=box(contact.querySelector('h2')), contactEnd=ctTitle.y+ctTitle.h*.30;
    svg.setAttribute('height',Math.ceil(ct.y+ct.h));svg.replaceChildren();strokes=[];nodes=[];
    // Entry line, then two halves of the frame grow around the portrait together.
    path([[W/2,heroEnd],[W/2,entryY],[mid,entryY],[mid,top]],heroEnd,top);
    path([[mid,top],[left,top],[left,bottom],[mid,bottom]],top,bottom);
    path([[mid,top],[right,top],[right,bottom],[mid,bottom]],top,bottom);
    // Continue directly out of the portrait frame and down the project gutter.
    path([[mid,bottom],[mid,exitY],[gutter,exitY]],bottom,exitY+35);
    const first=measureGlyph(chargeWords[0],0);
    const lastWord=chargeWords.at(-1);
    const last=measureGlyph(lastWord,lastWord.textContent.toLowerCase().lastIndexOf('e'));
    const ib=box(intro), turnY=ib.y+ib.h-24;
    const letterGap=2, enterX=first.left-letterGap, leaveX=last.right+letterGap;
    // Both horizontal connectors have identical length and spacing.
    const leg=Math.max(0,Math.min(enterX-gutter,W-gutter-leaveX));
    const entryTurn=enterX-leg,rightTurn=leaveX+leg;
    const approachY=first.y-24;
    chargeStart=first.y+30;
    chargeEnd=Math.max(chargeStart+130,last.y+70);
    const routeEnd=Math.max(chargeEnd+80,turnY+32);
    path([[gutter,exitY],[gutter,approachY],[entryTurn,approachY],[entryTurn,first.y]],exitY,first.y);
    path([[entryTurn,first.y],[enterX,first.y]],first.y,chargeStart);
    path([[leaveX,last.y],[rightTurn,last.y],[rightTurn,turnY],[gutter,turnY]],chargeEnd,routeEnd);
    const projectLine=path([[gutter,turnY],[gutter,joinY]],routeEnd,joinY);
    projectRoute={start:turnY,end:joinY,from:routeEnd,to:Math.max(routeEnd+1,joinY)};
    // Cut actual holes in the guide at the live title position, including sticky scrolling.
    const ns='http://www.w3.org/2000/svg',defs=document.createElementNS(ns,'defs'),mask=document.createElementNS(ns,'mask');
    mask.setAttribute('id','project-milestone-cutouts');mask.setAttribute('maskUnits','userSpaceOnUse');
    mask.setAttribute('x','0');mask.setAttribute('y','0');mask.setAttribute('width',W);mask.setAttribute('height',Math.ceil(ct.y+ct.h));
    const base=document.createElementNS(ns,'rect');base.setAttribute('width',W);base.setAttribute('height',Math.ceil(ct.y+ct.h));base.setAttribute('fill','white');mask.append(base);
    holes=titles.slice(0,-1).map(()=>{const hole=document.createElementNS(ns,'circle');hole.setAttribute('fill','black');mask.append(hole);return hole});
    defs.append(mask);svg.prepend(defs);projectLine.setAttribute('mask','url(#project-milestone-cutouts)');
    path([[gutter,joinY],[timelineX,joinY],[timelineX,tl.y]],joinY,Math.max(joinY+80,tl.y));
    const exitEdu=ed.y+ed.h-24;
    path([[timelineX,tl.y+tl.h],[timelineX,exitEdu],[gutter,exitEdu]],tl.y+tl.h,exitEdu+40);
    path([[gutter,exitEdu],[gutter,contactEnd-6]],exitEdu,contactEnd-6);
    // Project milestones live on the sticky headings in CSS, not in the
    // document-wide SVG. This guarantees the same position as each title.
    const ring=document.createElementNS('http://www.w3.org/2000/svg','circle');
    ring.classList.add('journey-node','journey-end');
    ring.setAttribute('cx',gutter);ring.setAttribute('cy',contactEnd);ring.setAttribute('r',6);
    svg.append(ring);nodes.push({ring,y:contactEnd});
    update();
  }
  function update(){
    const tip=scrollY+innerHeight*.86;
    strokes.forEach(({e,len,from,to})=>{const progress=reduced.matches?1:clamp((tip-from)/(to-from));e.style.strokeDashoffset=(1-progress)*len;e.style.visibility=progress===0?'hidden':'visible';});
    nodes.forEach(({ring,y})=>{ring.style.opacity=reduced.matches||tip>=y?1:0});
    const routeProgress=clamp((tip-projectRoute.from)/(projectRoute.to-projectRoute.from));
    const lineTip=projectRoute.start+(projectRoute.end-projectRoute.start)*routeProgress;
    titles.slice(0,-1).forEach((target,i)=>{
      const rect=target.getBoundingClientRect(), center=rect.top+rect.height*.5;
      const marker=getComputedStyle(target,'::before'),r=parseFloat(marker.width)/2;
      const hole=holes[i];hole.setAttribute('cx',gutter);hole.setAttribute('cy',scrollY+center);hole.setAttribute('r',r+0.25);
      target.classList.toggle('milestone-lit',reduced.matches||(routeProgress>0&&lineTip>=scrollY+center-r));
    });
    const charge=reduced.matches?1:clamp((tip-chargeStart)/(chargeEnd-chargeStart));
    const total=chargeWords.reduce((n,word)=>n+word.textContent.length,0);
    let prior=0;
    chargeWords.forEach(word=>{
      const len=word.textContent.length;
      word.style.setProperty('--charge',clamp((charge*total-prior)/len)*100+'%');
      prior+=len;
    });
    const tlRect=timeline.getBoundingClientRect();
    timeline.style.setProperty('--edu',reduced.matches?1:clamp((innerHeight*.86-tlRect.top)/Math.max(1,tlRect.height)));
    education.classList.toggle('dark-chapter',reduced.matches||education.getBoundingClientRect().top<innerHeight*.72);
    timeline.querySelectorAll('.education-step').forEach(step=>step.classList.toggle('milestone-lit',reduced.matches||step.getBoundingClientRect().top+8<=innerHeight*.86));
  }
  function schedule(){if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;update()})}}
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',build);image.addEventListener('load',build);
  new ResizeObserver(build).observe(document.querySelector('main'));
  reduced.addEventListener('change',build);
  build();
})();
if(matchMedia('(pointer: fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
 const halo=document.createElement('div');halo.className='cursor-halo';halo.setAttribute('aria-hidden','true');document.body.append(halo);
 window.addEventListener('pointermove',event=>{halo.style.setProperty('--cursor-x',event.clientX+'px');halo.style.setProperty('--cursor-y',event.clientY+'px')},{passive:true});
}
