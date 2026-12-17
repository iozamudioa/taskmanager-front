import { afterNextRender, Component, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <div class="profile-particles persistent-particles" aria-hidden="true">
        <i style="--x:2%;--y:3%;--delay:-0.00s;--duration:7s;--color:#6952d5"></i>
        <i style="--x:39%;--y:56%;--delay:-1.37s;--duration:8s;--color:#e6a23c"></i>
        <i style="--x:76%;--y:15%;--delay:-2.74s;--duration:9s;--color:#e879a9"></i>
        <i style="--x:17%;--y:68%;--delay:-4.11s;--duration:10s;--color:#58bba5"></i>
        <i style="--x:54%;--y:27%;--delay:-5.48s;--duration:11s;--color:#6952d5"></i>
        <i style="--x:91%;--y:80%;--delay:-6.85s;--duration:7s;--color:#e6a23c"></i>
        <i style="--x:32%;--y:39%;--delay:-8.22s;--duration:8s;--color:#e879a9"></i>
        <i style="--x:69%;--y:92%;--delay:-9.59s;--duration:9s;--color:#58bba5"></i>
        <i style="--x:10%;--y:51%;--delay:-10.96s;--duration:10s;--color:#6952d5"></i>
        <i style="--x:47%;--y:10%;--delay:-12.33s;--duration:11s;--color:#e6a23c"></i>
        <i style="--x:84%;--y:63%;--delay:-13.70s;--duration:7s;--color:#e879a9"></i>
        <i style="--x:25%;--y:22%;--delay:-15.07s;--duration:8s;--color:#58bba5"></i>
        <i style="--x:62%;--y:75%;--delay:-16.44s;--duration:9s;--color:#6952d5"></i>
        <i style="--x:3%;--y:34%;--delay:-17.81s;--duration:10s;--color:#e6a23c"></i>
        <i style="--x:40%;--y:87%;--delay:-19.18s;--duration:11s;--color:#e879a9"></i>
        <i style="--x:77%;--y:46%;--delay:-20.55s;--duration:7s;--color:#58bba5"></i>
        <i style="--x:18%;--y:5%;--delay:-21.92s;--duration:8s;--color:#6952d5"></i>
        <i style="--x:55%;--y:58%;--delay:-23.29s;--duration:9s;--color:#e6a23c"></i>
        <i style="--x:92%;--y:17%;--delay:-24.66s;--duration:10s;--color:#e879a9"></i>
        <i style="--x:33%;--y:70%;--delay:-26.03s;--duration:11s;--color:#58bba5"></i>
        <i style="--x:70%;--y:29%;--delay:-27.40s;--duration:7s;--color:#6952d5"></i>
        <i style="--x:11%;--y:82%;--delay:-28.77s;--duration:8s;--color:#e6a23c"></i>
        <i style="--x:48%;--y:41%;--delay:-30.14s;--duration:9s;--color:#e879a9"></i>
        <i style="--x:85%;--y:94%;--delay:-31.51s;--duration:10s;--color:#58bba5"></i>
        <i style="--x:26%;--y:53%;--delay:-32.88s;--duration:11s;--color:#6952d5"></i>
        <i style="--x:63%;--y:12%;--delay:-34.25s;--duration:7s;--color:#e6a23c"></i>
        <i style="--x:4%;--y:65%;--delay:-35.62s;--duration:8s;--color:#e879a9"></i>
        <i style="--x:41%;--y:24%;--delay:-36.99s;--duration:9s;--color:#58bba5"></i>
        <i style="--x:78%;--y:77%;--delay:-38.36s;--duration:10s;--color:#6952d5"></i>
        <i style="--x:19%;--y:36%;--delay:-39.73s;--duration:11s;--color:#e6a23c"></i>
        <i style="--x:56%;--y:89%;--delay:-41.10s;--duration:7s;--color:#e879a9"></i>
        <i style="--x:93%;--y:48%;--delay:-42.47s;--duration:8s;--color:#58bba5"></i>
        <i style="--x:34%;--y:7%;--delay:-43.84s;--duration:9s;--color:#6952d5"></i>
        <i style="--x:71%;--y:60%;--delay:-45.21s;--duration:10s;--color:#e6a23c"></i>
        <i style="--x:12%;--y:19%;--delay:-46.58s;--duration:11s;--color:#e879a9"></i>
        <i style="--x:49%;--y:72%;--delay:-47.95s;--duration:7s;--color:#58bba5"></i>
        <i style="--x:86%;--y:31%;--delay:-49.32s;--duration:8s;--color:#6952d5"></i>
        <i style="--x:27%;--y:84%;--delay:-50.69s;--duration:9s;--color:#e6a23c"></i>
        <i style="--x:64%;--y:43%;--delay:-52.06s;--duration:10s;--color:#e879a9"></i>
        <i style="--x:5%;--y:96%;--delay:-53.43s;--duration:11s;--color:#58bba5"></i>
        <i style="--x:42%;--y:55%;--delay:-54.80s;--duration:7s;--color:#6952d5"></i>
        <i style="--x:79%;--y:14%;--delay:-56.17s;--duration:8s;--color:#e6a23c"></i>
    </div>
    <div class="cursor-particles" aria-hidden="true"></div>
    <router-outlet />
  `,
  styles: [`
    .persistent-particles, .cursor-particles {
      position: fixed; inset: 0; overflow: hidden; pointer-events: none;
      z-index: 2;
    }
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
      const onMotionChange = () => { if (reducedMotion.matches) clear(); };
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('click', onBackgroundClick, { passive: true });
      reducedMotion.addEventListener('change', onMotionChange);
      destroy.onDestroy(() => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('click', onBackgroundClick);
        reducedMotion.removeEventListener('change', onMotionChange);
        clear();
      });
    }));
  }
}
