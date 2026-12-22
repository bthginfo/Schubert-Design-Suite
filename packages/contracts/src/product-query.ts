import {objectShape} from './stone-work.js';

/**
 * Everyday product search: several words in any order, common trade synonyms, sizes such as
 * "60 cm" or "170x75" and small typing errors. The same terms are used for stored products and
 * for the built-in reference list, so both answer alike.
 */
export type ProductTerm={text:string[];shapes:string[];sizesMm:number[]};
export type ProductQuery={terms:ProductTerm[];corrected:string|null};

/** PostgreSQL counterpart: `normalizedSql`. Both must fold the same characters. */
const FROM='äöüéèáàåßłø-./·,_()',TO='aoueeaaaslo        ';
export const normalizeProductText=(value:string)=>[...value.toLowerCase()].map(char=>{const at=FROM.indexOf(char);return at<0?char:TO[at];}).join('').replace(/ss/g,'s').replace(/\s+/g,' ').trim();
export const normalizedSql=(expression:string)=>`regexp_replace(replace(translate(lower(${expression}),'${FROM}','${TO}'),'ss','s'),'\\s+',' ','g')`;

/** Words people use for a thing, and the neutral shapes that belong to it. */
const groups:{words:string[];shapes:string[]}[]=[
 {words:['waschtisch','waschbecken','handwaschbecken','becken','lavabo','washbasin'],shapes:['washbasin','washbasin_round','washbasin_box','washbasin_column','washbasin_slab','washbasin_double']},
 {words:['doppelwaschtisch','doppelwaschbecken','doppelbecken'],shapes:['washbasin_double']},
 {words:['waschtischplatte'],shapes:['washbasin_slab']},
 {words:['waschschale','aufsatzbecken','aufsatzwaschtisch','schale rund'],shapes:['washbasin_round','washbasin_box']},
 {words:['badewanne','wanne','bathtub'],shapes:['bathtub','bathtub_rect','bathtub_oval','bathtub_classic']},
 {words:['duschwanne','duschtasse','duschflache','brausewanne'],shapes:['shower_tray']},
 {words:['duschwand','glaswand','duschabtrennung','duschkabine'],shapes:['shower_screen']},
 {words:['dusche','brause'],shapes:['shower_head','rain_shower','shower_tray','shower_screen']},
 {words:['kopfbrause','regendusche','regenbrause','duschsystem','duschkopf','deckenbrause'],shapes:['shower_head','rain_shower']},
 {words:['standwaschtisch','waschsaule'],shapes:['washbasin_column']},
 {words:['handtuchstange','handtuchhalter','badetuchhalter'],shapes:['towel_rail']},
 {words:['sauna','infrarotkabine','hamam','dampfbad'],shapes:['sauna']},
 {words:['armatur','wasserhahn','hahn','mischer','einhebelmischer'],shapes:['faucet','faucet_wall']},
 {words:['wc','toilette','klo','tiefspuler'],shapes:['wc','wc_floor']},
 {words:['stand wc','standwc','standklosett'],shapes:['wc_floor']},
 {words:['urinal','pissoir'],shapes:['urinal']},
 {words:['bidet'],shapes:['bidet','bidet_floor']},
 {words:['spiegel','lichtspiegel','badspiegel'],shapes:['mirror','mirror_round']},
 {words:['heizkorper','heizung','handtuchtrockner','handtuchwarmer','badheizkorper'],shapes:['radiator','radiator_panel','towel_rail']},
 {words:['spiegelschrank'],shapes:[]},
 {words:['mobel','schrank','unterschrank','waschtischunterschrank'],shapes:['cabinet']},
 {words:['spule','spulbecken','kuchenspule'],shapes:['sink']},
 {words:['laterne','grablaterne','grablampe','grablicht','ewiglicht'],shapes:['lantern']},
 {words:['wandleuchte','wandlampe','spiegelleuchte'],shapes:['wall_light']},
 {words:['deckenleuchte','deckenlampe','aufbauleuchte','badleuchte'],shapes:['ceiling_light']},
 {words:['leuchte','lampe'],shapes:['ceiling_light','wall_light','lantern']},
 {words:['vase','grabvase'],shapes:['vase']},
 {words:['schale','pflanzschale','grabschale','weihwasser'],shapes:['bowl']},
 {words:['kreuz','kruzifix'],shapes:['cross']},
 {words:['rund','runde','runder','rundes'],shapes:['mirror_round','washbasin_round']},
 {words:['bank','sitzbank'],shapes:['bench']},
];
const vocabulary=[...new Set(groups.flatMap(group=>group.words))];
const inMm=(value:string,unit:string|undefined)=>{const amount=Number(value.replace(',','.'));if(!(amount>0))return[];if(unit==='mm')return[amount];if(unit==='cm')return[amount*10];if(unit==='m')return[amount*1000];
 // Without a unit both readings are possible: 60 is 60 cm, 1700 is millimetres.
 return amount<30?[]:amount<300?[amount*10,amount]:[amount];};

/** Fewest single-character edits, stopping early above `limit`. */
export function editDistance(a:string,b:string,limit=2){
 if(Math.abs(a.length-b.length)>limit)return limit+1;let previous=Array.from({length:b.length+1},(_,i)=>i),older:number[]=[];
 for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++){let cost=Math.min(previous[j]!+1,row[j-1]!+1,previous[j-1]!+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])cost=Math.min(cost,older[j-2]!+1);row.push(cost);}older=previous;previous=row;}
 return previous[b.length]!;
}
/** `names` are known brand and series names; a mistyped word is replaced by the closest known one, unless it `occurs` somewhere as written. */
export function parseProductQuery(raw:string,names:readonly string[]=[],occurs:(word:string)=>boolean=()=>false):ProductQuery{
 const spelled=new Map(names.flatMap(name=>name.split(/[\s·,()/]+/)).filter(Boolean).map(word=>[normalizeProductText(word),word])),known=new Set([...vocabulary,...names.flatMap(name=>normalizeProductText(name).split(' '))].filter(word=>word.length>2));let corrected=raw.trim(),changed=false;const terms:ProductTerm[]=[];
 // "170 x 75 cm" and "170x75" are two sizes; the unit at the end counts for all of them.
 const prepared=raw.toLowerCase().replace(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?))?\s*(mm|cm|m)?(?![a-z])/g,(_,a,first,b,c,last)=>[a,b,c].filter(Boolean).map(value=>' '+value+'§'+(last??first??'')+' ').join(''))
  .replace(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m)(?![a-z0-9äöü])/g,' $1§$2 ');
 for(const part of prepared.split(/\s+/).filter(Boolean).slice(0,8)){
  const measured=/^(\d+(?:[.,]\d+)?)§(mm|cm|m)?$/.exec(part);
  if(measured){terms.push({text:[],shapes:[],sizesMm:inMm(measured[1]!,measured[2])});continue;}
  const word=normalizeProductText(part);if(!word)continue;
  if(/^\d+$/.test(word)){terms.push({text:[word],shapes:[],sizesMm:inMm(word,undefined)});continue;}
  let use=word;
  if(word.length>3&&!/\d/.test(word)&&![...known].some(item=>item.includes(word)||word.includes(item)&&item.length>3)&&!occurs(word)){
   const limit=word.length>6?2:1,close=[...known].map(item=>({item,distance:editDistance(word,item,limit)})).filter(row=>row.distance<=limit).sort((a,b)=>a.distance-b.distance||Number(b.item[0]===word[0])-Number(a.item[0]===word[0])||Math.abs(a.item.length-word.length)-Math.abs(b.item.length-word.length)||a.item.length-b.item.length)[0];
   if(close){use=close.item;changed=true;const at=corrected.toLowerCase().indexOf(part);if(at>=0)corrected=corrected.slice(0,at)+(spelled.get(use)??use)+corrected.slice(at+part.length);}
  }
  const exact=groups.filter(group=>group.words.includes(use)),synonyms=use.length<2?[]:exact.length?exact:groups.filter(group=>group.words.some(item=>item===use||use.length>3&&item.startsWith(use)||use.length>5&&use.startsWith(item)));
  // Plural endings are dropped for the text comparison only.
  const stem=use.length>5?use.replace(/(en|er|n|e|s)$/,''):use;
  terms.push({text:[...new Set([stem,...synonyms.filter(group=>group.words.includes(use)).flatMap(group=>group.words.filter(item=>item.length>3&&item!=='leuchte'))])],shapes:[...new Set(synonyms.flatMap(group=>group.shapes))],sizesMm:[]});
 }
 return{terms,corrected:changed?corrected:null};
}
/** A size counts as met within one centimetre; catalogues round differently. */
export const SIZE_TOLERANCE_MM=10;
export type SearchableProduct={text:string;shape?:string|null;sizesMm:(number|null)[]};
/** For texts that went through `normalizeProductText` already. */
export function matchesNormalizedProduct(query:ProductQuery,product:SearchableProduct){
 const text=product.text;
 return query.terms.every(term=>term.text.some(word=>text.includes(word))||!!product.shape&&term.shapes.includes(product.shape)||term.sizesMm.some(size=>product.sizesMm.some(value=>value!==null&&Math.abs(value-size)<=SIZE_TOLERANCE_MM)));
}

export const matchesProduct=(query:ProductQuery,product:SearchableProduct)=>matchesNormalizedProduct(query,{...product,text:normalizeProductText(product.text)});

/** "1800 x 850 x 530 mm", "180/85/53 cm" or "B 60 cm, T 46 cm, H 15 cm" as width, depth and height in mm. */
export function parseProductSize(raw:string):{width:string;depth:string;height:string|null}|null{
 const text=raw.toLowerCase().replace(/ /g,' ').replace(/(\d)\.(\d{3})(?!\d)/g,'$1$2'),scale=(unit:string|undefined)=>unit==='m'?1000:unit==='cm'?10:1,mm=(value:string,unit:string|undefined)=>String(Math.round(Number(value.replace(',','.'))*scale(unit)*10)/10);
 const chain=/(\d+(?:,\d+|\.\d+)?)\s*(mm|cm|m)?\s*[x×*/]\s*(\d+(?:,\d+|\.\d+)?)\s*(mm|cm|m)?(?:\s*[x×*/]\s*(\d+(?:,\d+|\.\d+)?)\s*(mm|cm|m)?)?(?![\d.,])/.exec(text);
 if(chain){const unit=chain[6]??chain[4]??chain[2];return{width:mm(chain[1]!,chain[2]??unit),depth:mm(chain[3]!,chain[4]??unit),height:chain[5]?mm(chain[5],chain[6]??unit):null};}
 const axis=(names:string)=>{const found=new RegExp(`(?:^|[^a-zäöü])(?:${names})\\s*[:=]?\\s*(\\d+(?:[.,]\\d+)?)\\s*(mm|cm|m)?(?![a-zäöü])`).exec(text)??new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(mm|cm|m)\\s*(?:${names})(?![a-zäöü])`).exec(text);return found?mm(found[1]!,found[2]):null;};
 const width=axis('breite|länge|breit|lang|b|l'),depth=axis('tiefe|ausladung|tief|t'),height=axis('höhe|hoch|h');return width&&depth?{width,depth,height}:null;
}
export const productShapeLabel=(key?:string|null)=>objectShape(key)?.label??null;
