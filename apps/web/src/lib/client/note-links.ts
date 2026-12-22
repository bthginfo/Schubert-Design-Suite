/** Notes may name their source by an internal address. Only these known pages become links; everything else stays text. */
const id='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const address=new RegExp(`(/(?:studio|inquiries)/${id}(?:\\?variant=${id})?)(?![\\w/?&=-])`,'gi');
export type NotePart={text:string;href?:string};
export function noteParts(value:unknown):NotePart[]{
 const text=String(value??''),parts:NotePart[]=[];let from=0;
 for(const match of text.matchAll(address)){if(/[\w.:/-]/.test(text[match.index-1]??''))continue;if(match.index>from)parts.push({text:text.slice(from,match.index)});parts.push({text:match[1].toLowerCase().startsWith('/studio')?'Planung öffnen':'Anfrage öffnen',href:match[1]});from=match.index+match[0].length;}
 if(from<text.length||!parts.length)parts.push({text:text.slice(from)});return parts;
}
