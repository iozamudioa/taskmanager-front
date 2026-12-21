import { Component, Input, Output, EventEmitter } from '@angular/core';
import { GlassModalComponent } from '../glass-modal/glass-modal.component';
@Component({selector:'app-pin-modal',standalone:true,imports:[GlassModalComponent],templateUrl:'./pin-modal.component.html',styleUrl:'./pin-modal.component.css'})
export class PinModalComponent {
 @Input() title = 'Ingresa tu PIN';
 @Input() disabled = false;
 @Input() error = '';
 @Input() success = false;
 @Output() closed = new EventEmitter<void>();
 @Output() accepted = new EventEmitter<void>();
 close(){if(!this.disabled)this.closed.emit();}
}
