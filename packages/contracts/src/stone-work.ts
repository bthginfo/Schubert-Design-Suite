import {z} from 'zod';

/**
 * Trade vocabulary of the stonemason: surface finishes, edge profiles, laying
 * patterns and neutral object shapes. The keys are stored in the plan; labels,
 * relief and visual values are read from here, so 2D, 3D, PDF, lists and the
 * assistant speak the same language. A key describes the wish for the design.
 * The binding technical profile stays the approved finish and edge record.
 */
export type SurfaceFinish={key:string;label:string;hint:string;relief:string|null;roughness:number;lighten:number;group:'fine'|'textured'|'hand'};
export const surfaceFinishes=[
 {key:'polished',label:'Poliert',hint:'Hochglänzend, zeigt Farbe und Zeichnung am kräftigsten.',relief:null,roughness:.09,lighten:0,group:'fine'},
 {key:'satin',label:'Satiniert',hint:'Seidenmatt mit weichem Schimmer.',relief:'honed',roughness:.34,lighten:.03,group:'fine'},
 {key:'honed',label:'Geschliffen',hint:'Matt und eben, Farbe etwas zurückgenommen.',relief:'honed',roughness:.52,lighten:.07,group:'fine'},
 {key:'leathered',label:'Geledert',hint:'Gebürstet, weich genarbt, seidig glänzend.',relief:'leathered',roughness:.38,lighten:.03,group:'textured'},
 {key:'flamed',label:'Geflammt',hint:'Rau durch Hitze, rutschhemmend. Üblich bei Granit, für Kalkstein und Marmor nicht geeignet.',relief:'flamed',roughness:.86,lighten:.17,group:'textured'},
 {key:'bush_hammered',label:'Gestockt',hint:'Gleichmäßig aufgeraut mit dem Stockhammer.',relief:'bush-hammered',roughness:.88,lighten:.22,group:'hand'},
 {key:'sandblasted',label:'Sandgestrahlt',hint:'Fein aufgeraut, matt.',relief:'sandblasted',roughness:.84,lighten:.18,group:'textured'},
 {key:'chiselled',label:'Scharriert',hint:'Parallele Schläge mit dem Scharriereisen.',relief:'chiselled',roughness:.86,lighten:.18,group:'hand'},
 {key:'pointed',label:'Gespitzt',hint:'Kräftige Hiebe mit dem Spitzeisen.',relief:'pointed',roughness:.9,lighten:.18,group:'hand'},
 {key:'rock_face',label:'Bruchrau',hint:'Gebrochene oder bossierte Naturfläche.',relief:'rock-face',roughness:.92,lighten:.16,group:'hand'},
 {key:'cleft',label:'Spaltrau',hint:'Natürlich gespalten, typisch für Schiefer und Quarzit.',relief:'cleft',roughness:.74,lighten:.06,group:'hand'},
 {key:'sawn',label:'Gesägt',hint:'Unbearbeitete Sägefläche mit feinen Spuren.',relief:'sawn',roughness:.72,lighten:.13,group:'fine'},
] as const satisfies readonly SurfaceFinish[];
export type SurfaceFinishKey=typeof surfaceFinishes[number]['key'];
const keys=<T extends readonly{key:string}[]>(list:T)=>list.map(item=>item.key) as [T[number]['key'],...T[number]['key'][]];
export const surfaceFinishSchema=z.enum(keys(surfaceFinishes));
export const surfaceFinish=(key?:string|null):SurfaceFinish|null=>surfaceFinishes.find(item=>item.key===key)??null;
export const surfaceFinishLabel=(key?:string|null)=>surfaceFinish(key)?.label??null;
/** What the stone shows as long as nobody chose a finish. Only used for the picture. */
export function assumedFinish(family?:string|null,purpose?:string|null):SurfaceFinishKey{
 if(family==='schiefer')return purpose==='memorial'?'honed':'cleft';if(family==='sandstein')return'sandblasted';
 if(family==='travertin'||family==='kalkstein')return'honed';return purpose==='step'||purpose==='floor'?'honed':'polished';
}

export type EdgeProfile={key:string;label:string;hint:string;defaultMm:string;sized:boolean};
export const edgeProfiles=[
 {key:'arris',label:'Gebrochen',hint:'Kante leicht gebrochen, die übliche Mindestbearbeitung.',defaultMm:'2',sized:true},
 {key:'sharp',label:'Scharfkantig',hint:'Gesägte Kante ohne Bearbeitung, zum Beispiel an einer Fuge.',defaultMm:'0',sized:false},
 {key:'chamfer',label:'Gefast',hint:'Fase unter 45 Grad.',defaultMm:'5',sized:true},
 {key:'round',label:'Gerundet',hint:'Viertelstab mit dem angegebenen Radius.',defaultMm:'10',sized:true},
 {key:'half_round',label:'Halbrund',hint:'Halbstab über die ganze Stärke.',defaultMm:'0',sized:false},
 {key:'ogee',label:'Karnies',hint:'Geschwungenes S-Profil.',defaultMm:'20',sized:true},
 {key:'cove',label:'Hohlkehle',hint:'Nach innen gerundetes Profil.',defaultMm:'15',sized:true},
 {key:'stepped',label:'Abgesetzt',hint:'Rechtwinkliger Absatz, auch Falz genannt.',defaultMm:'10',sized:true},
 {key:'rock_face',label:'Bossiert',hint:'Bruchrau von Hand geschlagen; das Maß ist die größte Vertiefung.',defaultMm:'15',sized:true},
] as const satisfies readonly EdgeProfile[];
export type EdgeProfileKey=typeof edgeProfiles[number]['key'];
export const edgeProfileKeySchema=z.enum(keys(edgeProfiles));
export const edgeProfile=(key?:string|null):EdgeProfile|null=>edgeProfiles.find(item=>item.key===key)??null;

export const layingPatterns=[
 {key:'grid',label:'Kreuzfuge',hint:'Fugen laufen in beide Richtungen durch.'},
 {key:'half_bond',label:'Halbverband',hint:'Jede Reihe um eine halbe Platte versetzt.'},
 {key:'third_bond',label:'Drittelverband',hint:'Jede Reihe um ein Drittel versetzt, ruhig bei langen Formaten.'},
 {key:'free_lengths',label:'Bahnen, freie Längen',hint:'Gleiche Breite, wechselnde Längen bis zum angegebenen Maß.'},
 {key:'herringbone',label:'Fischgrät',hint:'Schmale Platten im rechten Winkel zueinander.'},
] as const;
export type LayingPatternKey=typeof layingPatterns[number]['key'];
export const layingPatternSchema=z.enum(keys(layingPatterns));
export const layingPatternLabel=(key?:string|null)=>layingPatterns.find(item=>item.key===key)?.label??null;

export const letteringFinishes=[
 {key:'metal',label:'Metall',hint:'Aufgesetzte Metallbuchstaben oder Schriftzug.'},
 {key:'paint',label:'Farbig ausgelegt',hint:'Vertiefte Schrift mit Farbe.'},
 {key:'gold_leaf',label:'Vergoldet',hint:'Vertiefte Schrift mit Blattgold.'},
 {key:'natural',label:'Ohne Farbe',hint:'Schrift bleibt im Steinton.'},
] as const;
export const letteringFinishSchema=z.enum(keys(letteringFinishes));

export type ObjectShape={key:string;label:string;group:'bath'|'kitchen'|'grave'|'other';sizeMm:[number,number,number];color:string;words:RegExp};
/** Neutral shapes drawn exactly inside the stated outer dimensions. Not manufacturer models. */
export const objectShapes:readonly ObjectShape[]=[
 {key:'ceiling_light',label:'Deckenleuchte',group:'bath',sizeMm:[240,240,45],color:'#e9e9e6',words:/deckenleuchte|deckenlampe|aufbauleuchte|aufbaustrahler|ceiling (light|luminaire)/i},
 {key:'wall_light',label:'Wandleuchte',group:'bath',sizeMm:[120,160,260],color:'#c9cccd',words:/wandleuchte|wandlampe|wall (light|lamp)/i},
 {key:'faucet_wall',label:'Armatur, Wandmodell',group:'bath',sizeMm:[200,190,80],color:'#c9cccd',words:/wandarmatur|wandauslauf|unterputz.?armatur/i},
 {key:'shower_head',label:'Kopfbrause',group:'bath',sizeMm:[400,400,60],color:'#c9cccd',words:/deckenbrause|regenpaneel|wandkopfbrause/i},
 {key:'towel_rail',label:'Handtuchstange',group:'bath',sizeMm:[600,75,50],color:'#c9cccd',words:/handtuch(stange|halter)|badetuch(stange|halter)/i},
 {key:'washbasin_column',label:'Standwaschtisch',group:'bath',sizeMm:[480,480,850],color:'#f4f4f1',words:/standwasch|waschsäule|säulenwaschtisch/i},
 {key:'radiator_panel',label:'Flächenheizkörper',group:'bath',sizeMm:[500,75,1600],color:'#e9e9e6',words:/flächenheiz|plattenheiz/i},
 {key:'sauna',label:'Sauna',group:'bath',sizeMm:[2000,1500,2100],color:'#b98f62',words:/sauna|infrarotkabine|hamam/i},
 {key:'rain_shower',label:'Regendusche mit Handbrause',group:'bath',sizeMm:[300,460,1100],color:'#c9cccd',words:/regendusche|kopfbrause|duschsystem|duschsäule|brausegarnitur/i},
 {key:'faucet',label:'Armatur, Standmodell',group:'bath',sizeMm:[50,170,210],color:'#c9cccd',words:/armatur|mischer|faucet|wasserhahn|mixer/i},
 {key:'cabinet',label:'Unterschrank',group:'kitchen',sizeMm:[600,560,760],color:'#8b7a66',words:/schrank|cabinet|kommode|möbel|unterbau/i},
 {key:'washbasin_double',label:'Doppelwaschtisch',group:'bath',sizeMm:[1200,480,140],color:'#f4f4f1',words:/doppel(wasch|becken)/i},
 {key:'washbasin_slab',label:'Waschtisch mit Ablage',group:'bath',sizeMm:[1000,480,130],color:'#f4f4f1',words:/waschtischplatte|(waschtisch|becken).*ablage/i},
 {key:'bathtub_classic',label:'Badewanne mit Füßen',group:'bath',sizeMm:[1700,790,610],color:'#f4f4f1',words:/gusswanne|(wanne|bathtub).*(füße|feet)|löwenf/i},
 {key:'bathtub_oval',label:'Badewanne, oval freistehend',group:'bath',sizeMm:[1700,780,580],color:'#f4f4f1',words:/freistehend\w*.*wanne|wanne.*(freistehend|oval)|oval\w*.*wanne/i},
 {key:'bathtub_rect',label:'Badewanne, rechteckig',group:'bath',sizeMm:[1700,750,570],color:'#f4f4f1',words:/(einbau|rechteck)\w*.*wanne/i},
 {key:'bathtub',label:'Badewanne',group:'bath',sizeMm:[1700,750,570],color:'#f4f4f1',words:/badewanne|wanne|bathtub|\btub\b|bath\b/i},
 {key:'shower_tray',label:'Duschwanne',group:'bath',sizeMm:[1200,900,30],color:'#f1f1ee',words:/dusch(wanne|fläche|tasse)|shower tray/i},
 {key:'shower_screen',label:'Glaswand',group:'bath',sizeMm:[1000,10,2000],color:'#dfe9e8',words:/glaswand|duschwand|walk.?in|glasscheibe|duschabtrennung/i},
 {key:'urinal',label:'Urinal',group:'bath',sizeMm:[350,350,600],color:'#f4f4f1',words:/urinal/i},
 {key:'wc_floor',label:'WC, bodenstehend',group:'bath',sizeMm:[360,540,400],color:'#f4f4f1',words:/stand.?(wc|klosett)|(wc|toilette).*(bodenstehend|freistehend)/i},
 {key:'bidet_floor',label:'Bidet, bodenstehend',group:'bath',sizeMm:[360,540,400],color:'#f4f4f1',words:/stand.?bidet|bidet.*(bodenstehend|freistehend)/i},
 {key:'wc',label:'WC, wandhängend',group:'bath',sizeMm:[370,540,360],color:'#f4f4f1',words:/\bwc\b|toilette|klosett|toilet/i},
 {key:'bidet',label:'Bidet, wandhängend',group:'bath',sizeMm:[370,540,300],color:'#f4f4f1',words:/bidet/i},
 {key:'washbasin_round',label:'Waschschale, rund',group:'bath',sizeMm:[420,420,140],color:'#f4f4f1',words:/waschschale|waschtischschale|rund\w* (aufsatz|wasch)becken|(aufsatz|wasch)becken.*rund/i},
 {key:'washbasin_box',label:'Waschtisch, rechteckig',group:'bath',sizeMm:[600,400,120],color:'#f4f4f1',words:/rechteckig\w* (aufsatz|wasch)becken|(aufsatz|wasch)becken.*rechteck/i},
 {key:'washbasin',label:'Waschtisch',group:'bath',sizeMm:[650,490,160],color:'#f4f4f1',words:/waschtisch|waschbecken|handwasch|washbasin|aufsatzbecken|basin/i},
 {key:'mirror_round',label:'Spiegel, rund',group:'bath',sizeMm:[800,25,800],color:'#dfe5e6',words:/rund\w* (licht)?spiegel|spiegel.*(rund|Ø)/i},
 {key:'mirror',label:'Spiegel',group:'bath',sizeMm:[900,25,800],color:'#dfe5e6',words:/spiegel|mirror/i},
 {key:'radiator',label:'Handtuchheizkörper',group:'bath',sizeMm:[600,90,1500],color:'#e9e9e6',words:/heizk[öo]rper|radiator/i},
 {key:'sink',label:'Spülbecken',group:'kitchen',sizeMm:[540,440,200],color:'#c3c6c6',words:/spüle|spülbecken|\bsink\b/i},
 {key:'cooktop',label:'Kochfeld',group:'kitchen',sizeMm:[590,520,55],color:'#17191a',words:/kochfeld|induktion|cooktop/i},
 {key:'lantern',label:'Grablaterne',group:'grave',sizeMm:[140,140,240],color:'#7a5a38',words:/laterne|grablicht|lantern|ewiglicht/i},
 {key:'vase',label:'Grabvase',group:'grave',sizeMm:[130,130,220],color:'#7a5a38',words:/vase/i},
 {key:'bowl',label:'Pflanzschale',group:'grave',sizeMm:[400,400,140],color:'#7d7f7c',words:/schale|weihwasser|vogeltränke|bowl/i},
 {key:'cross',label:'Kreuz',group:'grave',sizeMm:[160,14,280],color:'#7a5a38',words:/kreuz|cross/i},
 {key:'portrait',label:'Porzellanbild, oval',group:'grave',sizeMm:[90,8,120],color:'#e9e6df',words:/porzellanbild|foto|medaillon|portrait/i},
 {key:'bench',label:'Sitzbank',group:'other',sizeMm:[1200,400,450],color:'#8b7355',words:/\bbank\b|sitzbank|bench/i},
 {key:'envelope',label:'Quader als Maßkörper',group:'other',sizeMm:[600,600,600],color:'#b9c4be',words:/$^/},
];
export const objectShapeKeys=objectShapes.map(item=>item.key) as [string,...string[]];
export const objectShapeSchema=z.enum(objectShapeKeys);
export const objectShape=(key?:string|null)=>objectShapes.find(item=>item.key===key)??null;
/** Reads the shape from the object name when none was chosen; unknown things stay a plain box. */
export function detectObjectShape(...texts:(string|null|undefined)[]):ObjectShape{
 for(const text of texts)if(text)for(const shape of objectShapes)if(shape.words.test(text))return shape;
 return objectShapes.at(-1)!;
}

/** Generic bulk density by rock type for the weight estimate when no data sheet value is stored. */
const typicalDensity:Record<string,number>={granit:2700,gabbro:2950,marmor:2710,kalkstein:2600,travertin:2450,sandstein:2300,quarzit:2680,schiefer:2780,onyx:2700};
export function densityOf(material:any):{kgM3:number;documented:boolean}|null{
 const stored=Number(material?.density_kg_m3??material?.properties?.densityKgM3);if(Number.isFinite(stored)&&stored>500)return{kgM3:stored,documented:true};
 const type=String(material?.properties?.stoneType??'').toLowerCase(),family=String(material?.properties?.family??'').toLowerCase();
 const typical=typicalDensity[type]??typicalDensity[family];return typical?{kgM3:typical,documented:false}:null;
}
