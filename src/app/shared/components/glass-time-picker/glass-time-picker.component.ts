import { Component, Input, Output, EventEmitter, ViewChild, ElementRef } from '@angular/core';
import { GlassModalComponent } from '../glass-modal/glass-modal.component';
@Component({
 selector:'app-glass-time-picker', standalone:true, imports:[GlassModalComponent],
 template:`
 <button type="button" class="trigger shared-glass-surface" (click)="open()" aria-label="Hora de inicio">{{ display }} <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button>
 @if (opened) {
 <dialog #timeDialog class="time-dialog" (cancel)="cancel($event)" (keydown.escape)="$event.stopPropagation()">
 <app-glass-modal title="Hora de inicio" size="sm" [layer]="1300" (closed)="opened=false">
 <div class="wheels">
 @for (column of columns; track $index; let c=$index) {
 <div class="wheel" tabindex="0" role="listbox" [attr.aria-label]="labels[c]" (scroll)="scroll($event,c)" (keydown.arrowup)="step($event,c,-1)" (keydown.arrowdown)="step($event,c,1)">
 @for (item of column; track $index; let i=$index) {
 <button type="button" role="option" [attr.aria-selected]="selected[c]===i" [class.active]="selected[c]===i" (click)="choose($event,c,i)">{{item}}</button>
 }
 </div>
 }
 </div>
 <div class="actions"><button type="button" class="shared-glass-surface" (click)="opened=false">Cancelar</button><button type="button" class="primary shared-glass-surface" (click)="accept()">Aceptar</button></div>
 </app-glass-modal>
 </dialog>
 }
 `,
 styles:[`
 :host{display:block;min-width:0}.time-dialog{position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;height:100%;max-width:none;max-height:none;background:transparent;overflow:visible;color:inherit}.time-dialog::backdrop{background:transparent}.trigger{width:100%;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border:1px solid #ffffffd9;border-radius:14px;background:#ffffff65;color:inherit;font:inherit;box-shadow:0 3px 10px #3322550b}
 .wheels{display:grid;grid-template-columns:1fr 1fr .85fr;gap:6px;position:relative;isolation:isolate}.wheels:before{content:'';position:absolute;inset:80px 0 auto;height:40px;border-radius:12px;background:#6952d51c;z-index:-1}
 .wheel{height:200px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;overscroll-behavior:contain;box-sizing:border-box;padding-block:80px}.wheel::-webkit-scrollbar{display:none}.wheel button{display:block;width:100%;height:40px;scroll-snap-align:center;border:0;background:transparent;font:inherit;font-size:20px;color:#777384;transition:color .15s,transform .15s}.wheel button.active{color:#6952d5;font-weight:700;transform:scale(1.12)}
 .actions{display:flex;gap:10px;margin-top:14px}.actions button{flex:1;padding:12px 8px;border:1px solid #ffffffcc;border-radius:14px;background:#ffffff80;color:#626575;font:inherit;font-weight:600}.actions .primary{color:#6952d5}
 `]
})
export class GlassTimePickerComponent {
 @Input() value: string | undefined = '08:00';
 @Output() valueChange = new EventEmitter<string>();
 opened=false;
 @ViewChild('timeDialog') set timeDialog(ref: ElementRef<HTMLDialogElement> | undefined) { if (!ref) return; const dialog=ref.nativeElement; dialog.showModal(); const initial=[...this.selected]; dialog.querySelectorAll<HTMLElement>('.wheel').forEach((el,i)=>{el.scrollTop=initial[i]*40;}); }
 cancel(event: Event){event.preventDefault();event.stopPropagation();this.opened=false;}
 labels=['Hora','Minutos','Periodo'];
 columns=[Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')),Array.from({length:60},(_,i)=>String(i).padStart(2,'0')),['AM','PM']];
 selected=[7,0,0];
 get display(){const [h,m]=(this.value||'08:00').split(':').map(Number);return String(h%12||12).padStart(2,'0')+':'+String(m).padStart(2,'0')+' '+(h>=12?'PM':'AM');}
 open(){const [h,m]=(this.value||'08:00').split(':').map(Number);this.selected=[(h%12||12)-1,m,h>=12?1:0];this.opened=true;}
 scroll(e:Event,c:number){const el=e.currentTarget as HTMLElement;this.selected[c]=Math.max(0,Math.min(this.columns[c].length-1,Math.round(el.scrollTop/40)));}
 choose(e:Event,c:number,i:number){this.selected[c]=i;(e.currentTarget as HTMLElement).parentElement?.scrollTo({top:i*40,behavior:'smooth'});}
 step(e:Event,c:number,d:number){e.preventDefault();const i=Math.max(0,Math.min(this.columns[c].length-1,this.selected[c]+d));this.selected[c]=i;(e.currentTarget as HTMLElement).scrollTo({top:i*40,behavior:'smooth'});}
 accept(){const h=(this.selected[0]+1)%12+this.selected[2]*12;this.valueChange.emit(String(h).padStart(2,'0')+':'+String(this.selected[1]).padStart(2,'0'));this.opened=false;}
}
