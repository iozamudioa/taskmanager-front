import { afterNextRender, Component, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <div class="ambient-orbs" aria-hidden="true"></div>
    <div class="cursor-particles" aria-hidden="true"></div>
    <svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none"><defs><filter id="glass-refraction-header" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".008 .018" numOctaves="1" seed="8" result="field"/><feComponentTransfer in="field" result="map"><feFuncR type="linear" slope=".45" intercept=".275"/><feFuncG type="linear" slope=".45" intercept=".275"/></feComponentTransfer><feDisplacementMap in="SourceGraphic" in2="map" scale="80" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="glass-refraction-card" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".008 .018" numOctaves="1" seed="8" result="field"/><feComponentTransfer in="field" result="map"><feFuncR type="linear" slope=".45" intercept=".275"/><feFuncG type="linear" slope=".45" intercept=".275"/></feComponentTransfer><feDisplacementMap in="SourceGraphic" in2="map" scale="60" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="glass-refraction-modal" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".008 .018" numOctaves="1" seed="8" result="field"/><feComponentTransfer in="field" result="map"><feFuncR type="linear" slope=".45" intercept=".275"/><feFuncG type="linear" slope=".45" intercept=".275"/></feComponentTransfer><feDisplacementMap in="SourceGraphic" in2="map" scale="80" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>
    <router-outlet />
  `,
  styles: [`
    .ambient-orbs, .cursor-particles {
      position: fixed; inset: 0; overflow: hidden; pointer-events: none;
      z-index: 2;
    }
    .ambient-orbs { z-index: 0; }
    .cursor-particles { z-index: 3; }
  `],
})
export class App {
  title = 'taskmanager-front';

  constructor() {
    const host: ElementRef<HTMLElement> = inject(ElementRef);
    const zone = inject(NgZone);
    const destroy = inject(DestroyRef);
    afterNextRender(() => zone.runOutsideAngular(() => {
      const layer = host.nativeElement.querySelector<HTMLElement>('.cursor-particles');
      if (!layer) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const colors = ['#6952d5', '#e6a23c', '#e879a9', '#58bba5'];
      const orbLayer = host.nativeElement.querySelector<HTMLElement>('.ambient-orbs');
      type Orb = { el: HTMLElement; x: number; y: number; vx: number; vy: number; r: number; age: number; life: number };
      const orbs: Orb[] = [];
      let frame = 0, previous = 0, stopped = false;
      const stopOrbs = () => {
        cancelAnimationFrame(frame); frame = 0; previous = 0;
        for (const orb of orbs) orb.el.remove();
        orbs.length = 0;
      };
      const spawn = (i: number, initial = false) => {
        if (!orbLayer) return;
        const w = orbLayer.clientWidth, h = orbLayer.clientHeight;
        const r = Math.min(17.5 + Math.random() * 32.5, w / 8, h / 8);
        if (r <= 0) return;
        let x = r, y = r, found = false;
        for (let attempt = 0; attempt < 100; attempt++) {
          x = r + Math.random() * Math.max(0, w - 2*r);
          y = r + Math.random() * Math.max(0, h - 2*r);
          if (orbs.every(o => Math.hypot(o.x-x,o.y-y) >= o.r+r+2)) { found = true; break; }
        }
        if (!found) return;
        const el = document.createElement('i'), color = colors[i % colors.length];
        Object.assign(el.style, { position:'absolute', left:'0', top:'0', width:2*r+'px', height:2*r+'px', borderRadius:'50%', background:color, filter:'blur(2px)', opacity:'0', willChange:'transform,opacity' });
        const angle = Math.random()*Math.PI*2, speed = 14+Math.random()*24, life = 16+Math.random()*14;
        orbLayer.appendChild(el);
        orbs.push({el,x,y,r,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,age:initial?Math.random()*life:0,life});
      };
      const tick = (now: number) => {
        if (!orbLayer || stopped || reducedMotion.matches) return;
        const dt = previous ? Math.min((now-previous)/1000,.04) : 0; previous=now;
        const w=orbLayer.clientWidth,h=orbLayer.clientHeight;
        for(let i=orbs.length-1;i>=0;i--){
          const o=orbs[i]; o.age+=dt;
          if(o.age>=o.life){o.el.remove();orbs.splice(i,1);continue;}
          o.x+=o.vx*dt;o.y+=o.vy*dt;
          if(o.x<o.r||o.x>w-o.r){o.x=Math.max(o.r,Math.min(w-o.r,o.x));o.vx=o.x<=o.r?Math.abs(o.vx):-Math.abs(o.vx);}
          if(o.y<o.r||o.y>h-o.r){o.y=Math.max(o.r,Math.min(h-o.r,o.y));o.vy=o.y<=o.r?Math.abs(o.vy):-Math.abs(o.vy);}
        }
        for(let pass=0;pass<3;pass++) for(let i=0;i<orbs.length;i++) for(let j=i+1;j<orbs.length;j++){
          const a=orbs[i],b=orbs[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),min=a.r+b.r+2;
          if(d>=min)continue;
          const nx=d>0?dx/d:1,ny=d>0?dy/d:0,over=(min-d)/2;
          a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
          const relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
          if(relative<0){a.vx+=relative*nx;a.vy+=relative*ny;b.vx-=relative*nx;b.vy-=relative*ny;}
        }
        for(const o of orbs){
          o.el.style.transform='translate3d('+(o.x-o.r)+'px,'+(o.y-o.r)+'px,0)';
          o.el.style.opacity=String(.20*Math.min(1,o.age/4,(o.life-o.age)/5));
        }
        if(orbs.length<9)spawn(Math.floor(Math.random()*colors.length));
        frame=requestAnimationFrame(tick);
      };
      const startOrbs = () => {
        if(!orbLayer||stopped||reducedMotion.matches||frame)return;
        for(let i=0;i<9;i++)spawn(i,true);
        frame=requestAnimationFrame(tick);
      };
      startOrbs();
      let lastTime = 0;
      let lastX = -100;
      let lastY = -100;
      let index = 0;
      const active = new Map<HTMLElement, Animation>();
      const clear = () => {
        for (const [particle, animation] of active) {
          animation.cancel();
          particle.remove();
        }
        active.clear();
      };
      const onMove = (event: PointerEvent) => {
        if (reducedMotion.matches || event.pointerType !== 'mouse') return;
        const now = performance.now();
        if (now - lastTime < 24 || Math.hypot(event.clientX - lastX, event.clientY - lastY) < 6) return;
        lastTime = now;
        lastX = event.clientX;
        lastY = event.clientY;
        if (active.size >= 32) return;
        const particle = document.createElement('i');
        const rectangle = index % 3 === 0;
        Object.assign(particle.style, {
          position: 'absolute', left: lastX + 'px', top: lastY + 'px',
          width: rectangle ? '5px' : '6px', height: rectangle ? '9px' : '6px',
          borderRadius: rectangle ? '1px' : '50%', background: colors[index++ % colors.length],
          pointerEvents: 'none',
        });
        layer.appendChild(particle);
        const dx = Math.random() * 24 - 12;
        const dy = -12 - Math.random() * 20;
        const animation = particle.animate([
          { opacity: .55, transform: 'translate(-50%, -50%) scale(1)' },
          { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.45)` },
        ], { duration: 400 + Math.random() * 300, easing: 'ease-out' });
        active.set(particle, animation);
        animation.onfinish = () => { active.delete(particle); particle.remove(); };
      };
      // Only explicitly recognized background surfaces can launch a burst.
      const backgroundSelector = '.select-user-container, .dashboard-wrapper, .dashboard-main, .members-grid, .family-board';
      let lastBurst = -Infinity;
      const onBackgroundClick = (event: MouseEvent) => {
        if (reducedMotion.matches || event.button !== 0 || event.detail === 0) return;
        if (!(event.target instanceof HTMLElement) || !event.target.matches(backgroundSelector)) return;
        if (document.querySelector('[aria-modal="true"], .pin-modal-overlay')) return;
        const now = performance.now();
        if (now - lastBurst < 180 || active.size > 32) return;
        lastBurst = now;
        for (let i = 0; i < 16; i++) {
          const particle = document.createElement('i');
          const rectangle = i % 3 === 0;
          Object.assign(particle.style, {
            position: 'absolute', left: event.clientX + 'px', top: event.clientY + 'px',
            width: rectangle ? '5px' : '6px', height: rectangle ? '9px' : '6px',
            borderRadius: rectangle ? '1px' : '50%', background: colors[i % colors.length],
            pointerEvents: 'none',
          });
          layer.appendChild(particle);
          const angle = i * Math.PI * 2 / 16;
          const distance = 32 + Math.random() * 48;
          const dx = Math.cos(angle) * distance;
          const dy = Math.sin(angle) * distance;
          const animation = particle.animate([
            { opacity: .95, transform: 'translate(-50%, -50%) scale(.7)' },
            { opacity: .8, offset: .35, transform: 'translate(' + dx * .55 + 'px, ' + dy * .55 + 'px) scale(1)' },
            { opacity: 0, transform: 'translate(' + dx + 'px, ' + (dy + 14) + 'px) rotate(90deg) scale(.3)' },
          ], { duration: 550 + Math.random() * 250, easing: 'ease-out' });
          active.set(particle, animation);
          animation.onfinish = () => { active.delete(particle); particle.remove(); };
        }
      };
      const onMotionChange = () => { if (reducedMotion.matches) { clear(); stopOrbs(); } else { startOrbs(); } };
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('click', onBackgroundClick, { passive: true });
      reducedMotion.addEventListener('change', onMotionChange);
      destroy.onDestroy(() => {
        stopped = true;
        stopOrbs();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('click', onBackgroundClick);
        reducedMotion.removeEventListener('change', onMotionChange);
        clear();
      });
    }));
  }
}
