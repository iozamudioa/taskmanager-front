import { Component, Input, Output, EventEmitter, OnInit, signal } from '@angular/core';
@Component({selector:'app-calendar',standalone:true,templateUrl:'./calendar.component.html',styleUrl:'./calendar.component.css'})
export class CalendarComponent implements OnInit {
 @Input() selected = '';
 @Input() min = '';
 @Input() max = '';
 @Output() dateSelected = new EventEmitter<Date>();
 @Output() todaySelected = new EventEmitter<void>();
 month = signal(new Date());
 direction = signal(1);
 private touch: {x:number,y:number}|null = null;
 ngOnInit(){const d=this.selected ? new Date(this.selected+'T12:00:00') : new Date();this.month.set(Number.isNaN(d.getTime())?new Date():d);}
 key(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
 get title(){return new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric'}).format(this.month());}
 get days(){const m=this.month(),s=new Date(m.getFullYear(),m.getMonth(),1,12);s.setDate(s.getDate()-s.getDay());return Array.from({length:42},(_,i)=>{const date=new Date(s);date.setDate(s.getDate()+i);const key=this.key(date);return {date,key,day:date.getDate(),outside:date.getMonth()!==m.getMonth(),today:key===this.key(new Date()),disabled:!!((this.min&&key<this.min)||(this.max&&key>this.max))};});}
 shift(n:number){const m=this.month();this.direction.set(n);this.month.set(new Date(m.getFullYear(),m.getMonth()+n,1,12));}
 start(e:TouchEvent){const p=e.touches[0];this.touch=p?{x:p.clientX,y:p.clientY}:null;}
 end(e:TouchEvent){const p=e.changedTouches[0],s=this.touch;this.touch=null;if(!p||!s)return;const x=p.clientX-s.x,y=p.clientY-s.y;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.4)this.shift(x<0?1:-1);}
 cancel(){this.touch=null;}
 get todayDisabled(){const k=this.key(new Date());return !!((this.min&&k<this.min)||(this.max&&k>this.max));}
}
