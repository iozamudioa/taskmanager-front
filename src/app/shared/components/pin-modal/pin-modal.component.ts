import { Component, Input, Output, EventEmitter, ElementRef, inject, OnDestroy } from '@angular/core';
@Component({selector:'app-pin-modal',standalone:true,templateUrl:'./pin-modal.component.html',styleUrl:'./pin-modal.component.css'})
export class PinModalComponent implements OnDestroy {
 @Input() title = 'Ingresa tu PIN';
 @Input() disabled = false;
 @Input() error = '';
 @Input() success = false;
 @Output() closed = new EventEmitter<void>();
 @Output() accepted = new EventEmitter<void>();
 private host = inject(ElementRef<HTMLElement>);
 private viewport = typeof window !== 'undefined' ? window.visualViewport : null;
 private sync = () => { if(this.viewport){this.host.nativeElement.style.setProperty('--vp-height',this.viewport.height+'px');this.host.nativeElement.style.setProperty('--vp-top',this.viewport.offsetTop+'px');} };
 constructor(){this.viewport?.addEventListener('resize',this.sync);this.viewport?.addEventListener('scroll',this.sync);this.sync();}
 ngOnDestroy(){this.viewport?.removeEventListener('resize',this.sync);this.viewport?.removeEventListener('scroll',this.sync);}
 close(){if(!this.disabled)this.closed.emit();}
}
