import { Component, ElementRef, ViewChild, input, output } from '@angular/core';

@Component({
 selector:'app-glass-popover', standalone:true,
 template:`<div class="anchor" #anchor><ng-content select="[popoverTrigger]"></ng-content></div>
 <div #panel popover="auto" class="panel" (toggle)="sync($event)" (keydown.escape)="$event.stopPropagation()"><ng-content></ng-content></div>`,
 styles:[`
 :host{display:block;min-width:0}
 .panel{position:fixed;inset:auto;margin:0;box-sizing:border-box;padding:4px 10px;border:1px solid #ffffffd9;border-radius:16px;background:linear-gradient(145deg,#fffffff5,#f0e9faf0);backdrop-filter:blur(24px);box-shadow:inset 0 1px 2px white,0 10px 28px #392b6640;overflow:auto;color:#6952d5}
 .panel:popover-open{animation:enter .16s ease-out}
 @keyframes enter{from{opacity:0;scale:.96;translate:0 -4px}to{opacity:1;scale:1;translate:0 0}}
 @media(prefers-reduced-motion:reduce){.panel:popover-open{animation:none}}
 `]
})
export class GlassPopoverComponent {
 width = input(240);
 opened = output<boolean>();
 @ViewChild('anchor',{static:true}) anchor!:ElementRef<HTMLElement>;
 @ViewChild('panel',{static:true}) panel!:ElementRef<HTMLElement>;
 toggle():void {
  const p=this.panel.nativeElement;
  if(p.matches(':popover-open')){this.close();return;}
  const a=this.anchor.nativeElement.getBoundingClientRect();
  const w=Math.min(this.width() || a.width,window.innerWidth-24);
  p.style.width=w+'px';
  p.style.left=Math.max(12,Math.min(a.left+(a.width-w)/2,window.innerWidth-w-12))+'px';
  const below=window.innerHeight-a.bottom-16, above=a.top-16;
  p.style.maxHeight=Math.max(80,Math.max(below,above))+'px';
  p.showPopover();
  const h=p.getBoundingClientRect().height;
  p.style.top=Math.max(8,below>=h||below>=above?a.bottom+8:a.top-h-8)+'px';
  this.opened.emit(true);
 }
 close():void {const p=this.panel.nativeElement;if(p.matches(':popover-open'))p.hidePopover();this.opened.emit(false);}
 sync(event:Event):void {this.opened.emit((event as ToggleEvent).newState==='open');}
}
