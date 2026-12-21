const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
/** Calendar day of the business (Europe/Berlin) as YYYY-MM-DD. Periods, due dates and document numbers follow this day, not UTC. */
export const berlinDay=(at:Date|string|number=new Date())=>day.format(new Date(at));
