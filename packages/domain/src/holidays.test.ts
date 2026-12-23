import {describe,expect,it} from 'vitest';
import {germanState,holidayRegion,sameHolidayRegion,statutoryHolidays} from './holidays.js';
const dates=(region:string,year:number)=>statutoryHolidays(region,year)!.map(day=>day.on);
describe('Statutory holidays',()=>{
 it('recognises a state by name, code and ISO code only',()=>{expect(['Bayern','by','DE-BY','Baden-Württemberg','Thüringen','Rheinland-Pfalz'].map(germanState)).toEqual(['BY','BY','BY','BW','TH','RP']);expect([germanState('Werk Nord'),germanState(''),germanState(null)]).toEqual([null,null,null]);});
 it('meets one spelling for one state and leaves other regions alone',()=>{expect(['RLP','de-rp',' rheinland pfalz ','NRW','Augsburg '].map(holidayRegion)).toEqual(['Rheinland-Pfalz','Rheinland-Pfalz','Rheinland-Pfalz','Nordrhein-Westfalen','Augsburg']);expect(sameHolidayRegion('DE-BY','Bayern')).toBe(true);expect(sameHolidayRegion('Augsburg','Bayern')).toBe(false);});
 it('knows the 2026 calendar of Rhineland-Palatinate',()=>expect(dates('Rheinland-Pfalz',2026)).toEqual(['2026-01-01','2026-04-03','2026-04-06','2026-05-01','2026-05-14','2026-05-25','2026-06-04','2026-10-03','2026-11-01','2026-12-25','2026-12-26']));
 it('follows Easter and the Saxon day of repentance',()=>{expect(dates('SN',2025)).toContain('2025-11-19');expect(dates('SN',2026)).toContain('2026-11-18');expect(dates('SN',2028)).toContain('2028-11-22');expect(dates('HE',2027)).toContain('2027-03-29');expect(dates('HE',2038)).toContain('2038-04-26');});
 it('has the right number of days per state',()=>{const count=(s:string)=>dates(s,2027).length;expect(['BW','BY','BE','BB','HB','HH','HE','MV','NI','NW','RP','SL','SN','ST','SH','TH'].map(count)).toEqual([12,12,10,12,10,10,10,11,10,11,11,12,11,11,10,11]);});
 it('proposes nothing for an unknown region or year',()=>{expect(statutoryHolidays('Werk Nord',2027)).toBeNull();expect(statutoryHolidays('BY',NaN)).toBeNull();});
});
