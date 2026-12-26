import { Component, inject, Output, EventEmitter, signal } from '@angular/core';
import { GlassMaterialService, GlassSettings } from '../../glass-material.service';
import { GlassModalComponent } from '../glass-modal/glass-modal.component';
import { LiquidGlassNavComponent, LiquidGlassNavItemComponent } from 'angular-liquid-glass';
@Component({selector:'app-glass-lab',standalone:true,imports:[GlassModalComponent,LiquidGlassNavComponent,LiquidGlassNavItemComponent],template:`
<app-glass-modal title="Liquid Glass Lab" size="lg" [layer]="1500" (closed)="closed.emit()">
 <div class="lab"><p>Mucho ingeniero para andar ajustando un vidrio.</p>
 <div class="modes">@for(m of modes;track m){<button type="button" [class.selected]="mode()===m" (click)="mode.set(m)">{{m}}</button>}</div>
 <div class="preview">
 @if(mode()==='Navbar'){<angular-liquid-glass-nav [scale]="material.settings().scale" [blur]="material.settings().blur+'px'" borderRadius="40px" textColor="#6952d5"><angular-liquid-glass-nav-item label="Hoy">◎</angular-liquid-glass-nav-item><angular-liquid-glass-nav-item label="Buscar">⌕</angular-liquid-glass-nav-item><angular-liquid-glass-nav-item label="Crear">＋</angular-liquid-glass-nav-item></angular-liquid-glass-nav>}
 @else{<div class="sample shared-glass-surface" [class.check]="mode()==='Palomita'" [style.border-radius.px]="material.settings().radius">
 @switch(mode()){ @case('Palomita'){<span class="tick">✓</span>} @case('Modal'){<b>Mi perfil</b><p>Cancelar · Guardar</p>} @case('Header'){<b>Hoy · Diciembre</b><p>☆ Hoy 30 · Mes 80</p>} @default{<b>Hacer tarea</b><p>13:00 – 13:30 · 10 pts</p>} }
 </div>}
 </div>
 @for(p of params;track p.key){<label><span>{{p.label}} <b>{{material.settings()[p.key]}}{{p.unit}}</b></span><input type="range" min="0" [max]="p.max" [step]="p.step" [value]="material.settings()[p.key]" (input)="change(p.key,$event)"></label>}
 <button class="shared-glass-surface action" type="button" (click)="save()">Aplicar y guardar</button>
 <button class="shared-glass-surface action" type="button" (click)="copy()">Exportar configuración JSON</button>
 <button class="shared-glass-surface action reset" type="button" (click)="reset()">Ya lo descompuse · Restablecer</button>
 <small aria-live="polite">{{status()}}</small>
 </div>
</app-glass-modal>`,styles:[`
.lab{display:grid;gap:12px;color:#39334d}.lab p{margin:0;font-size:.85rem}.modes{display:flex;flex-wrap:wrap;gap:5px}.modes button{border:0;background:transparent;color:#6952d5;padding:6px}.modes .selected{font-weight:700;border-bottom:2px solid #6952d5}.preview{min-height:140px;display:grid;place-items:center;background:radial-gradient(circle at 20% 35%,#b9a8ed 0 25px,transparent 26px),radial-gradient(circle at 70% 70%,#a6d9cd 0 35px,transparent 36px),radial-gradient(circle at 80% 15%,#eeb6ce 0 22px,transparent 23px)}.sample{padding:20px;width:85%;box-sizing:border-box}.sample.check{width:64px;height:64px;display:grid;place-items:center;padding:0}.tick{font-size:32px;color:#6952d5}.lab label{display:grid;gap:3px;font-size:.85rem}.lab label span{display:flex;justify-content:space-between}.lab input{width:100%;accent-color:#6952d5}.action{padding:10px;border:1px solid var(--glass-edge);border-radius:14px;color:#6952d5;font:inherit}.reset{color:#b42318}.lab small{text-align:center}
`]})
export class GlassLabComponent{
 @Output() closed=new EventEmitter<void>();
 readonly material=inject(GlassMaterialService);
 readonly mode=signal('Card');readonly status=signal('');
 readonly modes=['Card','Navbar','Header','Modal','Palomita'];
 readonly params:{key:keyof GlassSettings;label:string;max:number;step:number;unit:string}[]=[{key:'scale',label:'Refracción',max:250,step:1,unit:''},{key:'blur',label:'Desenfoque',max:20,step:.1,unit:' px'},{key:'tint',label:'Opacidad',max:100,step:1,unit:'%'},{key:'shine',label:'Reflejos',max:100,step:1,unit:'%'},{key:'sat',label:'Saturación',max:200,step:1,unit:'%'},{key:'radius',label:'Radio (muestra)',max:50,step:1,unit:' px'}];
 change(key:keyof GlassSettings,event:Event){this.material.apply({...this.material.settings(),[key]:Number((event.target as HTMLInputElement).value)});this.status.set('Cambios experimentales');}
 save(){this.status.set(this.material.save()?'Configuración guardada':'No se pudo guardar');}
 reset(){this.material.reset();this.status.set('Valores originales restaurados');}
 async copy(){try{await navigator.clipboard.writeText(JSON.stringify(this.material.settings(),null,2));this.status.set('JSON copiado');}catch{this.status.set('No se pudo copiar');}}
}
