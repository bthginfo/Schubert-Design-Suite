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
 * Surfaces shared by every accent. Neutral stone greys, so material photographs, drawings and
 * status colours stay the only saturated things on the work surface.
 */
export const surfacePalette={
 light:{canvas:'#eef0ef',paper:'#ffffff',ink:'#1a2221',muted:'#55615f',line:'#d5dbd9',lineSoft:'#e4e8e7',wash:'#e6eae8',input:'#ffffff',raised:'#ffffff'},
 dark:{canvas:'#121716',paper:'#1b2120',ink:'#ecf1ef',muted:'#a9b6b2',line:'#38423f',lineSoft:'#2a3331',wash:'#252d2b',input:'#161c1b',raised:'#242c2a'}
} as const;
/** The navigation is a dark slab in both modes; the accent only tints it. */
export const railPalette={ink:'#f3f6f4',muted:'#c3cdc8'} as const;
export const railTint=(accent:Appearance['accent'])=>`color-mix(in srgb,${accentPalette[accent].hover} 48%,#0f1413)`;

/** Only validated enums enter CSS; no arbitrary user CSS, storage reads or scripts. */
export function appearanceStyle(value:unknown):string{
 const parsed=appearanceSchema.safeParse(value),pref=parsed.success?parsed.data:defaultAppearance,p=accentPalette[pref.accent],l=surfacePalette.light,d=surfacePalette.dark;
 const pair=(name:string,light:string,dark:string)=>`--${name}:light-dark(${light},${dark})`;
 return [
  `color-scheme:${pref.mode==='system'?'light dark':pref.mode}`,
  pair('forest',p.light,p.dark),pair('forest-dark',p.hover,p.darkHover),pair('on-accent','#ffffff','#10201a'),
  pair('accent-wash',`color-mix(in srgb,${p.light} 10%,#fff)`,`color-mix(in srgb,${p.dark} 14%,${d.paper})`),
  pair('canvas',l.canvas,d.canvas),pair('paper',l.paper,d.paper),pair('ink',l.ink,d.ink),pair('muted',l.muted,d.muted),
  pair('line',l.line,d.line),pair('line-soft',l.lineSoft,d.lineSoft),pair('wash',l.wash,d.wash),
  pair('input-surface',l.input,d.input),pair('surface-raised',l.raised,d.raised),pair('workspace-surface',l.canvas,d.canvas),
  `--rail:${railTint(pref.accent)}`,`--rail-ink:${railPalette.ink}`,`--rail-muted:${railPalette.muted}`,
  '--rail-line:rgb(255 255 255 / .12)','--rail-hover:rgb(255 255 255 / .08)','--rail-active:rgb(255 255 255 / .15)',
  '--surface-shadow:0 1px 2px light-dark(#1a22211a,#00000040)',
  '--panel-shadow:none',
  '--overlay-shadow:0 2px 6px light-dark(#1a222114,#00000040),0 18px 48px light-dark(#1a22212e,#00000080)',
  pair('bronze','#7c5f38','#dbbd89'),
  pair('danger','#a12f27','#ffb5af'),pair('danger-wash','#fbeae8','#3b2423'),
  pair('warning','#7d5200','#f0c97d'),pair('warning-wash','#fbf0d8','#352c1a'),
  pair('success','#1f6547','#9bd9b7'),pair('success-wash','#e3f1e9','#1a3328'),
  pair('info','#235a8c','#a8cdf0'),pair('info-wash','#e5eef7','#1c2d3d'),
  '--text:var(--ink)','--surface:var(--paper)'
 ].join(';');
}
