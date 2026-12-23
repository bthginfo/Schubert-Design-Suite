/** Statutory public holidays of the German states. A proposal for the holiday calendar; a person still checks and confirms it. */
const states:Record<string,string>={BW:'Baden-Württemberg',BY:'Bayern',BE:'Berlin',BB:'Brandenburg',HB:'Bremen',HH:'Hamburg',HE:'Hessen',MV:'Mecklenburg-Vorpommern',NI:'Niedersachsen',NW:'Nordrhein-Westfalen',RP:'Rheinland-Pfalz',SL:'Saarland',SN:'Sachsen',ST:'Sachsen-Anhalt',SH:'Schleswig-Holstein',TH:'Thüringen'};
const everyday:Record<string,string>={nrw:'NW',rlp:'RP',meckpomm:'MV',nds:'NI',bawue:'BW'};
const plain=(value:string)=>value.trim().toLowerCase().replace(/^de-/,'').replaceAll('ü','ue').replace(/[^a-z]/g,'');
export const germanStates=Object.values(states);
/** State code for „Bayern“, „BY“ or „DE-BY“; null for any other region. */
export function germanState(region:unknown):string|null{
 const wanted=plain(String(region??''));return (Object.hasOwn(everyday,wanted)?everyday[wanted]!:null)??Object.keys(states).find(code=>code.toLowerCase()===wanted||plain(states[code]!)===wanted)??null;
}
/** One spelling per state, so employment and calendar meet: „RLP“ and „DE-RP“ become „Rheinland-Pfalz“. Any other region stays as written. */
export function holidayRegion(value:unknown):string{const state=germanState(value);return state?states[state]!:String(value??'').trim();}
export const sameHolidayRegion=(a:unknown,b:unknown)=>holidayRegion(a).toLowerCase()===holidayRegion(b).toLowerCase();
/** The same comparison inside a query; `column` is a fixed name from our own code. Approved records keep their original spelling. */
export function holidayRegionSql(column:string):string{
 const spellings=Object.entries(states).map(([code,name])=>{const known=[code.toLowerCase(),plain(name),...Object.keys(everyday).filter(short=>everyday[short]===code)];return `WHEN regexp_replace(replace(regexp_replace(lower(trim(${column})),'^de-',''),'ü','ue'),'[^a-z]','','g') IN(${known.map(item=>`'${item}'`).join(',')}) THEN '${name.toLowerCase()}'`;});
 return `CASE ${spellings.join(' ')} ELSE lower(trim(${column})) END`;
}
/** Easter Sunday in the Gregorian calendar (Meeus/Jones/Butcher). */
function easter(year:number):number{
 const a=year%19,b=Math.floor(year/100),c=year%100,d=b>>2,e=b%4,g=Math.floor((8*b+13)/25),h=(19*a+b-d-g+15)%30,i=c>>2,k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+19*l)/433),month=Math.floor((h+l-7*m+90)/25);
 return Date.UTC(year,month-1,(h+l-7*m+33*month+19)%32);
}
export function statutoryHolidays(region:unknown,year:number):{on:string;name:string}[]|null{
 const state=germanState(region);if(!state||!Number.isInteger(year)||year<2024||year>2100)return null;
 const day=86400000,iso=(time:number)=>new Date(time).toISOString().slice(0,10),sunday=easter(year),result:{on:string;name:string}[]=[];
 const fixed=(month:number,date:number,name:string,only?:string)=>{if(!only||only.split(' ').includes(state))result.push({on:iso(Date.UTC(year,month-1,date)),name});};
 const moving=(offset:number,name:string,only?:string)=>{if(!only||only.split(' ').includes(state))result.push({on:iso(sunday+offset*day),name});};
 fixed(1,1,'Neujahr');fixed(1,6,'Heilige Drei Könige','BW BY ST');fixed(3,8,'Internationaler Frauentag','BE MV');
 moving(-2,'Karfreitag');moving(0,'Ostersonntag','BB');moving(1,'Ostermontag');fixed(5,1,'Tag der Arbeit');moving(39,'Christi Himmelfahrt');moving(49,'Pfingstsonntag','BB');moving(50,'Pfingstmontag');moving(60,'Fronleichnam','BW BY HE NW RP SL');
 fixed(8,15,'Mariä Himmelfahrt','SL');fixed(9,20,'Weltkindertag','TH');fixed(10,3,'Tag der Deutschen Einheit');fixed(10,31,'Reformationstag','BB HB HH MV NI SN ST SH TH');fixed(11,1,'Allerheiligen','BW BY NW RP SL');
 // Repentance day: the Wednesday before 23 November.
 if(state==='SN'){const limit=new Date(Date.UTC(year,10,22));result.push({on:iso(limit.getTime()-((limit.getUTCDay()+4)%7)*day),name:'Buß- und Bettag'});}
 fixed(12,25,'1. Weihnachtstag');fixed(12,26,'2. Weihnachtstag');return result.sort((a,b)=>a.on.localeCompare(b.on));
}
