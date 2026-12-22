import {editDistance,normalizeProductText} from './product-query.js';

/** Stone types a person can choose for an own stone; `family` selects structure, density and usual finish. */
export const ownStoneTypes=[
 {key:'granit',label:'Granit'},{key:'marmor',label:'Marmor'},{key:'kalkstein',label:'Kalkstein'},{key:'sandstein',label:'Sandstein'},{key:'travertin',label:'Travertin'},
 {key:'quarzit',label:'Quarzit'},{key:'schiefer',label:'Schiefer'},{key:'onyx',label:'Onyx'},
] as const;
export type StoneFamily=typeof ownStoneTypes[number]['key'];

/** Rough tones for quick filtering. The words are what people type for them. */
export const stoneTones=[
 {key:'white',label:'Weiß',color:'#eceae5',words:'weiss hell white bianco'},{key:'beige',label:'Beige',color:'#d6c5a6',words:'beige creme gelb sand hell'},
 {key:'grey',label:'Grau',color:'#96999a',words:'grau silber grigio'},{key:'black',label:'Schwarz',color:'#2a2c2e',words:'schwarz dunkel anthrazit nero'},
 {key:'green',label:'Grün',color:'#5f7461',words:'grun verde'},{key:'blue',label:'Blau',color:'#66809a',words:'blau azul'},{key:'red',label:'Rot und Braun',color:'#965f50',words:'rot braun rosa rosso'},
] as const;
export type StoneTone=typeof stoneTones[number]['key'];
export function stoneTone(hex:string):StoneTone{
 const [r,g,b]=[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255) as [number,number,number],high=Math.max(r,g,b),low=Math.min(r,g,b),light=(high+low)/2,range=high-low;
 const hue=range?(high===r?((g-b)/range+6)%6:high===g?(b-r)/range+2:(r-g)/range+4)*60:0;
 if(light<.24)return'black';if(range<.055)return light>.8?'white':light<.3?'black':'grey';
 if(light>.86)return'white';if(hue>=70&&hue<175)return'green';if(hue>=175&&hue<275)return'blue';if(hue>=24&&hue<70)return light>.5?'beige':range<.09?'grey':'red';return'red';
}
/** Several words in any order; a mistyped word still finds the name it is close to. */
export function stoneSearch(raw:string,stones:readonly {text:string;tone:StoneTone}[]):{hits:number[];corrected:boolean}{
 const words=normalizeProductText(raw).split(' ').filter(Boolean),texts=stones.map(stone=>normalizeProductText(stone.text+' '+stoneTones.find(item=>item.key===stone.tone)!.words));
 const find=(match:(text:string,word:string)=>boolean)=>texts.flatMap((text,index)=>words.every(word=>match(text,word))?[index]:[]);
 const exact=find((text,word)=>text.includes(word));if(exact.length||!words.length)return{hits:exact,corrected:false};
 const near=find((text,word)=>text.includes(word)||word.length>3&&!/\d/.test(word)&&text.split(' ').some(item=>item.length>3&&editDistance(word,item,word.length>6?2:1)<=(word.length>6?2:1)));
 return{hits:near,corrected:near.length>0};
}
