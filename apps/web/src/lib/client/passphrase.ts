// Random words plus a four-digit number (~43 bits): long, typeable and easy to read aloud.
const words = ["Granit","Marmor","Meissel","Sockel","Stele","Werkbank","Kiesel","Quader","Gneis","Basalt","Fliese","Kante","Schliff","Lasur","Ahorn","Linde","Birke","Wiese","Hafen","Bruecke","Garten","Sonne","Morgen","Brunnen","Turm","Feder","Laterne","Kompass","Anker","Pinsel","Hobel","Winkel","Felsen","Quelle","Wolke","Regen","Nebel","Sommer","Winter","Herbst","Fruehling","Flamme","Kerze","Spiegel","Fenster","Treppe","Balkon","Pfeiler","Bogen","Kuppel","Mosaik","Relief","Patina","Ocker","Silber","Bronze","Kupfer","Zinn","Lehm","Sand","Kreide","Schiefer"];

/** Suggestion for an initial password that one person hands to another. */
export function passphrase() {
  const random = new Uint32Array(6);
  crypto.getRandomValues(random);
  return `${Array.from(random.slice(0, 5), (value) => words[value % words.length]).join("-")}-${1000 + (random[5] % 9000)}`;
}
