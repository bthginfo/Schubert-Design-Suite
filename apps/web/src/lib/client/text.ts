/** A separating dot stays with the word before it, so no line ever starts with „·“. */
export const keepDots=(text:string)=>text.replace(/ +· */g,'\u00a0· ');
