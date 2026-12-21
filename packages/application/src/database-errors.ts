const answers:Record<string,{status:number;code:string;message:string}>={
 '23505':{status:409,code:'DUPLICATE',message:'Dieser eindeutige Wert oder Vorgang besteht bereits.'},
 '23503':{status:422,code:'REFERENCE',message:'Eine Verknüpfung ist nicht mehr verfügbar. Daten erneut öffnen.'},
 '23P01':{status:409,code:'TIME_OVERLAP',message:'Die Zeit überschneidet sich mit einer vorhandenen Erfassung. Bitte die vorhandenen Zeiten prüfen.'},
};
/** What a person can do about a rule the database itself refused. Everything else stays a general failure without internals. */
export function databaseErrorAnswer(error:unknown){const code=(error as {code?:unknown}|null)?.code;return typeof code==='string'&&Object.hasOwn(answers,code)?answers[code]!:null;}
