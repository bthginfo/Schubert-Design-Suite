import {z} from 'zod';

export const accentNames={forest:'Waldgrün',ocean:'Ozeanblau',violet:'Violett',rose:'Beere',clay:'Terrakotta',slate:'Graphit'} as const;
export const darkAccentNames={forest:'Mintgrün',ocean:'Hellblau',violet:'Flieder',rose:'Rosé',clay:'Apricot',slate:'Silbergrau'} as const;
export const appearanceModes={light:'Hell',dark:'Dunkel',system:'Wie mein Gerät'} as const;
export const appearanceSchema=z.object({accent:z.enum(['forest','ocean','violet','rose','clay','slate']),mode:z.enum(['light','dark','system'])}).strict();
export type Appearance=z.infer<typeof appearanceSchema>;
export const defaultAppearance:Appearance={accent:'forest',mode:'light'};
export const accentPalette={
 forest:{light:'#315c4c',hover:'#244638',dark:'#9fd5ba',darkHover:'#bce8cf'},
 ocean:{light:'#245aa0',hover:'#18437c',dark:'#a3c9ff',darkHover:'#c1dcff'},
 violet:{light:'#6b45a0',hover:'#503178',dark:'#d0b5f6',darkHover:'#e1ccff'},
 rose:{light:'#984368',hover:'#75304f',dark:'#f2b3cd',darkHover:'#ffd0e2'},
 clay:{light:'#934c31',hover:'#723921',dark:'#edb79d',darkHover:'#ffd3bd'},
 slate:{light:'#4b5868',hover:'#34404f',dark:'#bdcbdc',darkHover:'#d7e0ec'}
} as const;
/**
 * Surfaces shared by every accent: a workbench of warm stone grey. `canvas` is the bench itself,
 * `well` lies below it, `paper` and `raised` lie on top. Stones, plans and customer colours stay
 * the only saturated things in view.
 */
export const surfacePalette={
 light:{canvas:'#eceae6',paper:'#fbfaf8',raised:'#ffffff',input:'#ffffff',wash:'#e6e3de',well:'#e2dfda',ink:'#1d1f1e',muted:'#575b58',line:'#d3cfc8',lineSoft:'#dedbd5',fieldEdge:'#85827b'},
 dark:{canvas:'#141615',paper:'#1f2221',raised:'#262a28',input:'#181b1a',wash:'#2b2f2d',well:'#0f1110',ink:'#eeece7',muted:'#b0b1ab',line:'#393d3a',lineSoft:'#2b2e2c',fieldEdge:'#7c817c'}
} as const;
/** The navigation is a slab of dark granite in both modes. It never takes the accent. `grain` is its lightest mineral. */
export const railPalette={stone:'#1b1d1c',grain:'#3d403e',ink:'#f4f2ee',muted:'#c9c7c0'} as const;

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
  `--rail:${railPalette.stone}`,`--rail-ink:${railPalette.ink}`,`--rail-muted:${railPalette.muted}`,
  '--rail-line:rgb(255 255 255 / .12)','--rail-hover:rgb(255 255 255 / .07)','--rail-active:rgb(255 255 255 / .12)',
  // One window, top left: raised things catch light on two edges and lose it on the other two.
  '--bevel:inset 1px 1px 0 light-dark(#ffffff,#ffffff1f),inset -1px -1px 0 light-dark(#1d1f1e14,#00000066)',
  '--contact:0 1px 2px light-dark(#1d1f1e1f,#00000073),1px 3px 6px light-dark(#1d1f1e0f,#00000040)',
  '--cast:1px 2px 3px light-dark(#1d1f1e26,#00000080),4px 10px 20px light-dark(#1d1f1e1f,#00000066),10px 26px 48px light-dark(#1d1f1e1a,#00000059)',
  '--pressed:inset 1px 2px 3px light-dark(#1d1f1e1f,#00000080)',
  '--surface-shadow:0 1px 2px light-dark(#1d1f1e1f,#00000073),1px 3px 6px light-dark(#1d1f1e0f,#00000040)',
  '--panel-shadow:none',
  '--overlay-shadow:0 2px 6px light-dark(#1d1f1e1a,#00000059),2px 18px 48px light-dark(#1d1f1e33,#0000008c)',
  pair('bronze','#7a5a1e','#e0bd79'),
  pair('danger','#9f2d25','#ffb4ab'),pair('danger-wash','#f8e6e2','#3c2320'),
  pair('warning','#7a4f00','#f1c878'),pair('warning-wash','#f7ecd3','#352b17'),
  pair('success','#1d6344','#98d8b4'),pair('success-wash','#e0eee6','#193225'),
  pair('info','#22578a','#a6ccf0'),pair('info-wash','#e2ebf4','#1b2c3c'),
  '--text:var(--ink)','--surface:var(--paper)'
 ].join(';');
}
