import { Injectable, inject, signal } from '@angular/core';
import { LiquidGlassFilterService } from 'angular-liquid-glass';
export const GLASS_DEFAULTS={scale:120,blur:.5,tint:0,shine:98,sat:120,radius:22};
export type GlassSettings=typeof GLASS_DEFAULTS;
@Injectable({providedIn:'root'})
export class GlassMaterialService {
 private engine=inject(LiquidGlassFilterService);
 private cleanups:(()=>void)[]=[];
 private key='taskmanager.glass.lab';
 readonly settings=signal({...GLASS_DEFAULTS});
 private active=false;
 init(){
  this.active=true;
  let saved:Partial<GlassSettings>={};
  try{saved=JSON.parse(localStorage.getItem(this.key)||'{}')||{};}catch{}
  const v={...GLASS_DEFAULTS};
  for(const k of Object.keys(v) as (keyof GlassSettings)[]){const n=saved[k];if(typeof n==='number'&&Number.isFinite(n))v[k]=Math.max(0,Math.min(n,({scale:250,blur:20,tint:100,shine:100,sat:200,radius:50})[k]));}
  this.apply(v);
 }
 apply(v:GlassSettings){
  const previous=this.settings();this.settings.set({...v});
  if(!this.active)return;
  if(!this.cleanups.length||previous.scale!==v.scale){
   this.cleanups.forEach(fn=>fn());
   this.cleanups=[['header',v.scale*2/3],['card',v.scale],['modal',v.scale*2/3]].map(([name,scale])=>this.engine.create('taskmanager-glass-'+name,Number(scale)));
  }
  const s=document.documentElement.style;
  s.setProperty('--glass-tint','rgba(255,255,255,'+v.tint/100+')');
  s.setProperty('--glass-blur','blur('+v.blur+'px) saturate('+v.sat+'%)');
  s.setProperty('--glass-specular','inset 1px 2px 2px rgba(255,255,255,'+v.shine/100+'),inset -1px -2px 3px rgba(105,82,213,'+v.shine/450+')');
 }
 save(){try{localStorage.setItem(this.key,JSON.stringify(this.settings()));return true;}catch{return false;}}
 reset(){try{localStorage.removeItem(this.key);}catch{}this.apply({...GLASS_DEFAULTS});}
 destroy(){this.cleanups.forEach(fn=>fn());this.cleanups=[];this.active=false;}
}
