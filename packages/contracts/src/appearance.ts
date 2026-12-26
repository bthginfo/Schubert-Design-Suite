import {z} from 'zod';

export const accentNames={forest:'Waldgrün',ocean:'Ozeanblau',violet:'Violett',rose:'Beere',clay:'Terrakotta',slate:'Graphit'} as const;
export const darkAccentNames={forest:'Mintgrün',ocean:'Hellblau',violet:'Flieder',rose:'Rosé',clay:'Apricot',slate:'Silbergrau'} as const;
export const appearanceModes={light:'Hell',dark:'Dunkel',system:'Wie mein Gerät'} as const;
export const appearanceSchema=z.object({accent:z.enum(['forest','ocean','violet','rose','clay','slate']),mode:z.enum(['light','dark','system'])}).strict();
export type Appearance=z.infer<typeof appearanceSchema>;
export const defaultAppearance:Appearance={accent:'forest',mode:'light'};
export const accentPalette={
 forest:{light:'#1a6a4a',hover:'#125037',dark:'#7fd6ae',darkHover:'#a5e6c8'},
 ocean:{light:'#1b5bb8',hover:'#144793',dark:'#8fbdff',darkHover:'#b7d4ff'},
 violet:{light:'#6a3fb2',hover:'#522f8d',dark:'#cbb1ff',darkHover:'#dfccff'},
 rose:{light:'#a33468',hover:'#802751',dark:'#ffaacb',darkHover:'#ffc9de'},
 clay:{light:'#9c4421',hover:'#7b3418',dark:'#ffb496',darkHover:'#ffcdb8'},
 slate:{light:'#435162',hover:'#2f3a47',dark:'#b9c7d8',darkHover:'#d5dee9'}
} as const;
/**
 * Surfaces shared by every accent: a neutral ground and white groups that carry the content. They take
 * no colour of their own, so photos, plans and the one accent are what the eye finds.
 */
export const surfacePalette={
 light:{canvas:'#f3f3f7',paper:'#ffffff',raised:'#ffffff',input:'#ffffff',wash:'#e9e9ee',well:'#e9e9ee',ink:'#1c1c1e',muted:'#5c5c63',line:'#d8d8dd',lineSoft:'#e8e8ec',fieldEdge:'#86868d'},
 dark:{canvas:'#0b0b0d',paper:'#1a1a1d',raised:'#1f1f23',input:'#141417',wash:'#2e2e33',well:'#060607',ink:'#f3f3f5',muted:'#aeaeb5',line:'#3c3c42',lineSoft:'#2f2f34',fieldEdge:'#7e7e86'}
} as const;
/** The navigation floats as a pane of glass; these are the colours it settles on over the bare ground. */
export const railPalette={
 light:{surface:'#fbfbfd',ink:'#1c1c1e',muted:'#515158'},
 dark:{surface:'#1a1a1d',ink:'#f3f3f5',muted:'#b6b6bd'}
} as const;

/** Only validated enums enter CSS; no arbitrary user CSS, storage reads or scripts. */
export function appearanceStyle(value:unknown):string{
 const parsed=appearanceSchema.safeParse(value),pref=parsed.success?parsed.data:defaultAppearance,p=accentPalette[pref.accent],l=surfacePalette.light,d=surfacePalette.dark;
 const pair=(name:string,light:string,dark:string)=>`--${name}:light-dark(${light},${dark})`;
 return [
  `color-scheme:${pref.mode==='system'?'light dark':pref.mode}`,
  pair('forest',p.light,p.dark),pair('forest-dark',p.hover,p.darkHover),pair('on-accent','#ffffff','#10201a'),
  pair('accent-wash',`color-mix(in srgb,${p.light} 10%,#fff)`,`color-mix(in srgb,${p.dark} 14%,${d.paper})`),
  pair('canvas',l.canvas,d.canvas),pair('paper',l.paper,d.paper),pair('ink',l.ink,d.ink),pair('muted',l.muted,d.muted),
  pair('line',l.line,d.line),pair('line-soft',l.lineSoft,d.lineSoft),pair('wash',l.wash,d.wash),pair('well',l.well,d.well),
  pair('input-surface',l.input,d.input),pair('surface-raised',l.raised,d.raised),pair('workspace-surface',l.canvas,d.canvas),pair('field-edge',l.fieldEdge,d.fieldEdge),
  pair('rail',railPalette.light.surface,railPalette.dark.surface),pair('rail-ink',railPalette.light.ink,railPalette.dark.ink),pair('rail-muted',railPalette.light.muted,railPalette.dark.muted),
  pair('rail-line','#1c1c1e14','#ffffff1a'),pair('rail-hover','#1c1c1e0f','#ffffff12'),pair('rail-active',l.wash,d.wash),
  // Liquid glass: what floats above the page lets it shimmer through and catches the light at its rim.
  pair('glass','#ffffffc2','#2a2a2fb8'),
  '--glass-rim:inset 0 0 0 .5px light-dark(#ffffffe6,#ffffff26),inset 0 1px 1px light-dark(#ffffff,#ffffff38),0 0 0 .5px light-dark(#0000001f,#00000080),0 2px 6px light-dark(#0000000a,#00000040),0 10px 32px light-dark(#0000001f,#00000080)',
  // Depth comes from the layer alone: a hair of an edge and a soft shadow, never a bevel.
  '--contact:0 0 0 .5px light-dark(#0000001a,#ffffff1a),0 1px 2px light-dark(#0000000f,#00000059)',
  '--cast:0 1px 3px light-dark(#0000001f,#00000080),0 10px 28px light-dark(#0000001a,#00000066)',
  '--surface-shadow:0 1px 2px light-dark(#0000000a,#00000000)',
  '--panel-shadow:none',
  '--overlay-shadow:0 0 0 .5px light-dark(#00000024,#ffffff24),0 6px 16px light-dark(#00000014,#00000059),0 24px 64px light-dark(#0000002e,#0000008c)',
  pair('bronze','#a04a00','#ffb469'),
  pair('danger','#9f2d25','#ffb4ab'),pair('danger-wash','#f8e6e2','#3c2320'),
  pair('warning','#7a4f00','#f1c878'),pair('warning-wash','#f7ecd3','#352b17'),
  pair('success','#1d6344','#98d8b4'),pair('success-wash','#e0eee6','#193225'),
  pair('info','#22578a','#a6ccf0'),pair('info-wash','#e2ebf4','#1b2c3c'),
  '--text:var(--ink)','--surface:var(--paper)'
 ].join(';');
}
