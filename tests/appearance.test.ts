import {describe,it,expect} from 'vitest';
import {accentPalette,appearanceSchema,appearanceStyle,defaultAppearance,railPalette,surfacePalette} from '@schubert/contracts';
const channels=(hex:string)=>hex.slice(1).match(/../g)!.map(x=>parseInt(x,16));
const luminance=(hex:string)=>{const rgb=channels(hex).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
const contrast=(a:string,b:string)=>{const l=[luminance(a),luminance(b)].sort((x,y)=>y-x);return(l[0]+.05)/(l[1]+.05);};
/** The same sRGB mix the browser computes for color-mix(in srgb, a share, b). */
const mix=(a:string,share:number,b:string)=>{const x=channels(a),y=channels(b);return '#'+x.map((value,index)=>Math.round(value*share+y[index]*(1-share)).toString(16).padStart(2,'0')).join('');};
const {light,dark}=surfacePalette;
describe('Curated personal presentation',()=>{
 it.each(Object.entries(accentPalette))('%s meets normal-text contrast in both modes, including hover and tinted surfaces',(_,p)=>{
  for(const color of[p.light,p.hover])for(const surface of['#ffffff',light.canvas,light.wash,mix(p.light,.1,'#ffffff')])expect(contrast(color,surface)).toBeGreaterThanOrEqual(4.5);
  for(const color of[p.dark,p.darkHover])for(const surface of[dark.canvas,dark.paper,dark.raised,mix(p.dark,.14,dark.paper)])expect(contrast(color,surface)).toBeGreaterThanOrEqual(4.5);
 });
 it('keeps the navigation readable on the granite rail, also under the pointer and in the open area',()=>{
  // The slab never takes the accent; its lightest grain is the hardest case for the dimmed entries.
  for(const surface of[railPalette.stone,railPalette.grain,mix('#ffffff',.07,railPalette.grain),mix('#000000',.34,railPalette.grain)])for(const color of[railPalette.ink,railPalette.muted])expect(contrast(color,surface)).toBeGreaterThanOrEqual(4.5);
 });
 it('keeps text readable on every surface of both modes',()=>{
  for(const mode of[light,dark])for(const surface of[mode.canvas,mode.paper,mode.wash,mode.well,mode.input,mode.raised])for(const color of[mode.ink,mode.muted])expect(contrast(color,surface)).toBeGreaterThanOrEqual(4.5);
  // The edge of a field is its only outline, so it has to be visible against the field and against the page.
  for(const mode of[light,dark])for(const surface of[mode.canvas,mode.paper,mode.input])expect(contrast(mode.fieldEdge,surface)).toBeGreaterThanOrEqual(3);
  expect(appearanceStyle({accent:'ocean',mode:'dark'})).toContain(`--canvas:light-dark(${light.canvas},${dark.canvas})`);
 });
 it('rejects arbitrary CSS and safely falls back for corrupt preferences',()=>{const invalid={accent:'red;display:none',mode:'dark'};expect(appearanceSchema.safeParse(invalid).success).toBe(false);expect(appearanceStyle(invalid)).toBe(appearanceStyle(defaultAppearance));expect(appearanceStyle({accent:'ocean',mode:'system'})).toContain('color-scheme:light dark');});
});
