import { Component, ElementRef, Input, Output, EventEmitter, ViewChild } from '@angular/core';
@Component({selector:'app-pin-input',standalone:true,templateUrl:'./pin-input.component.html',styleUrl:'./pin-input.component.css'})
export class PinInputComponent {
 @Input() value = '';
 @Input() length = 4;
 @Input() disabled = false;
 @Input() visible = false;
 @Input() label = 'PIN';
 @Input() hint = 'done';
 @Output() valueChange = new EventEmitter<string>();
 @Output() visibleChange = new EventEmitter<boolean>();
 @Output() enter = new EventEmitter<void>();
 @ViewChild('field') field?: ElementRef<HTMLInputElement>;
 get slots(): string[] { return Array.from({length:this.length},(_,i)=>this.value[i] ?? ''); }
 focus(): void { this.field?.nativeElement.focus(); }
 change(event: Event): void { const el=event.target as HTMLInputElement; const value=el.value.replace(/\D/g,'').slice(0,this.length); el.value=value; this.valueChange.emit(value); }
}
