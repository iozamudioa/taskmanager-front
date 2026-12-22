import { afterNextRender, Component, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <div class="ambient-orbs" aria-hidden="true"></div>
    <div class="cursor-particles" aria-hidden="true"></div>
    <router-outlet />
  `,
  styles: [`
    .ambient-orbs, .cursor-particles {
      position: fixed; inset: 0; overflow: hidden; pointer-events: none;
      z-index: 2;
    }
    .ambient-orbs { z-index: 1; }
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
      const orbAnimations = new Map<HTMLElement, Animation>();
      let stopped = false;
      const stopOrbs = () => {
        for (const [orb, animation] of orbAnimations) { animation.cancel(); orb.remove(); }
        orbAnimations.clear();
      };
      const launchOrb = (i: number, initial = false) => {
        if (!orbLayer || stopped || reducedMotion.matches) return;
        const orb = document.createElement('i');
        const size = 35 + Math.random() * 65;
        const color = colors[i % colors.length];
        Object.assign(orb.style, {
          position: 'absolute', left: '0', top: '0', width: size + 'px', height: size + 'px',
          borderRadius: '50%', background: 'radial-gradient(circle at 30% 25%, #ffffff80, ' + color + ' 55%, ' + color + ')',
          filter: 'blur(2px)', pointerEvents: 'none', opacity: '0'
        });
        const point = (scale: number) => 'translate(' + (Math.random() * orbLayer.clientWidth - size / 2) + 'px,' + (Math.random() * orbLayer.clientHeight - size / 2) + 'px) scale(' + scale + ')';
        const start = point(.7), middle = point(1.1), end = point(.8);
        orbLayer.appendChild(orb);
        const duration = 16000 + Math.random() * 14000;
        const animation = orb.animate([
          { transform: start, opacity: 0 },
          { transform: start, opacity: .25, offset: .2 },
          { transform: middle, opacity: .38, offset: .5 },
          { transform: end, opacity: 0 }
        ], { duration, easing: 'linear' });
        if (initial) animation.currentTime = Math.random() * duration;
        orbAnimations.set(orb, animation);
        animation.onfinish = () => { orbAnimations.delete(orb); orb.remove(); launchOrb(i); };
      };
      const startOrbs = () => { for (let i = 0; i < 9; i++) launchOrb(i, true); };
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
