/** A separating dot stays with the word before it, so no line ever starts with „·“. */
export const keepDots=(text:string)=>text.replace(/ +· */g,'\u00a0· ');
/** „16 Stunden“ instead of „16 Stunde“; units such as m² or Stück stay as they are. */
export const plural=(amount:string)=>/^1\u00a0/.test(amount)?amount:amount.replace(/\u00a0(Stunde|Tag|Pauschale)$/,(_,unit:string)=>'\u00a0'+({Stunde:'Stunden',Tag:'Tage',Pauschale:'Pauschalen'} as Record<string,string>)[unit]);
