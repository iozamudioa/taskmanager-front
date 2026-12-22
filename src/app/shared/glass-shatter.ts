type Point = { x: number; y: number };
type Shard = { points: Point[]; center: Point; vx: number; vy: number; spin: number; tint: string };
export function shatterGlass(card: HTMLElement, impact?: Point): { finished: Promise<void>; cancel: () => void } {
  const rect = card.getBoundingClientRect();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !rect.width || !rect.height || rect.bottom <= 0 || rect.top >= innerHeight) return { finished: Promise.resolve(), cancel: () => {} };
  const w = rect.width, h = rect.height;
  const clamp = (v: number, max: number) => Math.max(max * .12, Math.min(max * .88, v));
  const origin = { x: clamp(impact ? impact.x - rect.left : w * (.35 + Math.random() * .3), w), y: clamp(impact ? impact.y - rect.top : h * (.3 + Math.random() * .4), h) };
  const boundary: Point[] = [];
  const edge = (a: Point, b: Point, n: number) => {
    boundary.push(a);
    for (let i = 1; i < n; i++) { const t = (i + (Math.random() - .5) * .7) / n; boundary.push({ x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t }); }
  };
  edge({x:0,y:0},{x:w,y:0},5); edge({x:w,y:0},{x:w,y:h},3); edge({x:w,y:h},{x:0,y:h},5); edge({x:0,y:h},{x:0,y:0},3);
  const ring = boundary.map(p => { const t = .28 + Math.random()*.42; return {x:origin.x+(p.x-origin.x)*t,y:origin.y+(p.y-origin.y)*t}; });
  const shards: Shard[] = [];
  const add = (points: Point[]) => {
    const center = {x:points.reduce((v,p)=>v+p.x,0)/points.length,y:points.reduce((v,p)=>v+p.y,0)/points.length};
    const angle = Math.atan2(center.y-origin.y,center.x-origin.x)+(Math.random()-.5)*.65;
    const speed = 55+Math.random()*125;
    shards.push({points,center,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-35,spin:(Math.random()-.5)*2.4,tint:Math.random()>.5?'rgba(255,255,255,.48)':'rgba(160,145,225,.22)'});
  };
  for(let i=0;i<boundary.length;i++){const j=(i+1)%boundary.length;add([origin,ring[i],ring[j]]);add([ring[i],boundary[i],boundary[j],ring[j]]);}
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  if(!ctx) return {finished:Promise.resolve(),cancel:()=>{}};
  const dpr=Math.min(devicePixelRatio||1,2), vw=innerWidth,vh=innerHeight;
  canvas.width=vw*dpr;canvas.height=vh*dpr;
  Object.assign(canvas.style,{position:'fixed',inset:'0',width:vw+'px',height:vh+'px',pointerEvents:'none',zIndex:'1300'});
  canvas.setAttribute('aria-hidden','true');document.body.appendChild(canvas);
  const pieces = shards.map(shard => {
    const element = document.createElement('div');
    const xs = shard.points.map(p=>p.x), ys = shard.points.map(p=>p.y);
    const x=Math.min(...xs), y=Math.min(...ys), width=Math.max(...xs)-x, height=Math.max(...ys)-y;
    const polygon=shard.points.map(p=>`${p.x-x}px ${p.y-y}px`).join(',');
    Object.assign(element.style,{position:'fixed',left:(rect.left+x)+'px',top:(rect.top+y)+'px',width:width+'px',height:height+'px',clipPath:`polygon(${polygon})`,pointerEvents:'none',zIndex:'1301',visibility:'hidden',transformOrigin:`${shard.center.x-x}px ${shard.center.y-y}px`});
    const optical=document.createElement('div');
    Object.assign(optical.style,{position:'absolute',inset:'0',backdropFilter:'blur(3px) saturate(155%)',webkitBackdropFilter:'blur(3px) saturate(155%)',filter:'var(--glass-optical-card)'});
    const tint=document.createElement('div');
    Object.assign(tint.style,{position:'absolute',inset:'0',background:'var(--glass-card-tint)'});
    const outline=document.createElementNS('http://www.w3.org/2000/svg','svg');
    outline.setAttribute('viewBox',`0 0 ${width} ${height}`);
    Object.assign(outline.style,{position:'absolute',inset:'0',width:'100%',height:'100%'});
    const line=document.createElementNS('http://www.w3.org/2000/svg','polygon');
    line.setAttribute('points',shard.points.map(p=>`${p.x-x},${p.y-y}`).join(' '));
    line.setAttribute('fill','none');line.setAttribute('stroke','rgba(255,255,255,.95)');line.setAttribute('stroke-width','2.5');
    outline.appendChild(line);element.append(optical,tint,outline);document.body.appendChild(element);
    return {element,shard,burst:Math.random()>.72?1.8:1,spin:Math.random()>.35?shard.spin*1.8:0};
  });
  const oldOpacity=card.style.opacity;
  let frame=0, done=false, resolve!:()=>void;
  const finished=new Promise<void>(r=>resolve=r);
  const cancel=()=>{if(done)return;done=true;cancelAnimationFrame(frame);canvas.remove();pieces.forEach(p=>p.element.remove());card.style.opacity=oldOpacity;resolve();};
  const start=performance.now();
  const draw=(now:number)=>{
    const elapsed=now-start; if(elapsed>=900){cancel();card.style.opacity='0';return;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,vw,vh);
    const breaking=elapsed>=180, t=Math.max(0,(elapsed-180)/720);
    if(breaking){
      card.style.opacity='0';
      for(const {element,shard,burst,spin} of pieces){
        element.style.visibility='visible';
        element.style.transform=`translate(${shard.vx*t*burst}px,${shard.vy*t*burst+110*t*t}px) rotate(${spin*t}rad)`;
        element.style.opacity=String(Math.pow(1-t,.65));
      }
      frame=requestAnimationFrame(draw);return;
    }
    for(const shard of shards){
      ctx.save();ctx.translate(rect.left+shard.center.x+(breaking?shard.vx*t:0),rect.top+shard.center.y+(breaking?shard.vy*t+110*t*t:0));
      if(breaking)ctx.rotate(shard.spin*t);
      ctx.globalAlpha=breaking?Math.pow(1-t,.7):Math.min(1,elapsed/120);
      ctx.beginPath();shard.points.forEach((p,i)=>{const x=p.x-shard.center.x,y=p.y-shard.center.y;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.closePath();
      if(breaking){ctx.fillStyle=shard.tint;ctx.fill();}
      ctx.strokeStyle=breaking?'rgba(255,255,255,.95)':'rgba(105,82,160,.55)';ctx.lineWidth=breaking?1.4:.8;ctx.stroke();ctx.restore();
    }
    frame=requestAnimationFrame(draw);
  };
  frame=requestAnimationFrame(draw);return {finished,cancel};
}
