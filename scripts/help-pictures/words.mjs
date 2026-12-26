/** Demo entries are marked „TEST“ and numbered by machine. In a picture they look like everyday entries; nothing here is a real person. */
const kinds={AUF:'AU',ORDERS:'AU',QUOTES:'AN',ANFRAGE:'AF',INQUIRIES:'AF',CUSTOMERS:'KD',SUPPLIERS:'LI',PRODUCTS:'AR',STOCK:'ST','CHANGE-ORDER':'NT','PURCHASE-ORD':'BE'};
const people={Owner:'Alex Muster',Office:'Kim Muster',Finance:'Robin Muster',Planner:'Sascha Muster',Dispatcher:'Toni Muster',Workshop:'Luca Muster',Employee:'Jona Muster',HR:'Maxime Muster',TaxAdvisor:'Kanzlei Muster',TechAdmin:'Technik Muster',SuperAdmin:'Verwaltung Muster','Super Admin':'Verwaltung Muster','Tech Admin':'Technik Muster','Tax Advisor':'Kanzlei Muster'};
export const invented=text=>text
 .replace(/TESTDATEN · frei erfunden[^"\\<]*/g,'Zufahrt über den Hof. Bitte vor dem Kommen kurz anrufen.')
 .replace(/TEST(\d?)(?:-(\d))?-TEST-([A-Z-]+)-(\d+)/g,(_,run,row,kind,number)=>`${kinds[kind]??'NR'}-2026-0${row??0}${number}`)
 .replace(/TEST-([A-Z-]+)-(\d+)/g,(_,kind,number)=>`${kinds[kind]??'NR'}-2026-00${number}`)
 .replace(/Usability \w+/g,'Familie Bauer')
 .replace(/keine echte Bankbewegung/gi,'Anzahlung Küche')
 .replace(/\bTest (Super Admin|Tech Admin|Tax Advisor|Owner|Office|Finance|Planner|Dispatcher|Workshop|Employee|HR|TaxAdvisor|TechAdmin|SuperAdmin)\b/g,(_,role)=>people[role])
 .replace(/TEST [·–-] /g,'').replace(/ · Usability [a-z0-9]+/g,'')
 .replace(/Testbetrieb(?=[",<])/g,'Schubert Naturstein')
 .replace(/test-\d-[0-9a-z]+@example\.invalid/g,'familie@beispiel.de').replace(/@example\.invalid/g,'@beispiel.de').replace(/\.[0-9a-f]{8}@schubert\.test/g,'@beispiel.de');
