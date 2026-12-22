import { Component, Input } from '@angular/core';
@Component({selector:'app-points-indicator',standalone:true,template:`<span class="session-points" [class.points-bump]="pulse" title="Puntos de hoy">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.44 1.08 6.26L12 17.35 6.37 20.3l1.08-6.26L2.9 9.6l6.3-.9z"/></svg> Hoy <strong>{{ today }}</strong>
                    </span>
                    <span class="session-points month" [class.points-bump]="pulse" title="Puntos del mes">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4"/></svg> Mes <strong>{{ month }}</strong>
                    </span>`,styles:[`
:host{display:inline-flex;align-items:center;gap:6px;color:#6952d5;font-size:.72rem;font-weight:500;white-space:nowrap}
.session-points{display:inline-flex;align-items:center;gap:3px;background:transparent;border:0;border-radius:0;box-shadow:none;padding:0;color:#6952d5;font-size:.72rem;font-weight:500;white-space:nowrap}
.session-points strong{font-size:.82rem;font-weight:750;font-variant-numeric:tabular-nums}
.session-points.month::before{content:"·";color:#a69abf;margin-right:3px}
svg{width:13px;height:13px;flex:none}
.points-bump{animation:points-bump .4s ease}
@keyframes points-bump{50%{transform:scale(1.1)}}
@media(prefers-reduced-motion:reduce){.points-bump{animation:none}}
`]})
export class PointsIndicatorComponent{@Input() today=0;@Input() month=0;@Input() pulse=false;}
