/** Records this person opened last, kept on this device only and cleared when signing out. */
export interface RecentRecord {href:string;label:string;kind:string;note?:string;at:number}
const key=(userId:string)=>'schubert:recent:'+encodeURIComponent(userId);
const usable=(value:unknown):value is RecentRecord=>{const entry=value as RecentRecord|null;return !!entry&&typeof entry.href==='string'&&/^\/[a-z-]+\/[\da-f-]{36}$/i.test(entry.href)&&typeof entry.label==='string'&&typeof entry.kind==='string';};

export function recentRecords(userId:string|undefined):RecentRecord[]{
 if(!userId)return [];
 try{const stored=JSON.parse(localStorage.getItem(key(userId))??'[]');return Array.isArray(stored)?stored.filter(usable).slice(0,12):[];}catch{return [];}
}
export function rememberRecord(userId:string|undefined,entry:Omit<RecentRecord,'at'>):void{
 if(!userId||!usable({...entry,at:0}))return;
 try{localStorage.setItem(key(userId),JSON.stringify([{...entry,label:entry.label.slice(0,160),at:Date.now()},...recentRecords(userId).filter(known=>known.href!==entry.href)].slice(0,12)));}catch{/* Works without device storage; the list just stays empty. */}
}
export function forgetRecords(userId:string|undefined):void{if(userId)try{localStorage.removeItem(key(userId));}catch{/* Nothing stored. */}}
