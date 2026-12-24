import {describe,expect,test} from 'vitest';
import {areaGroups,phoneTargets,splitAreas} from './navigation.ts';

const team=['dispatch','time','leave','team','leave-entitlements','work-schedules','resources','employment-periods','cost-rates','work-calendars','time-openings','time-adjustments'].map(slug=>({slug,label:slug}));

describe('areas in the menu',()=>{
 test('a short department stays whole',()=>{const few=team.slice(0,5);expect(splitAreas('team','Owner',few)).toEqual({daily:few,more:[]});});
 test('a long department shows the four a role needs every day, in the order it uses them',()=>{
  expect(splitAreas('team','HR',team).daily.map(area=>area.slug)).toEqual(['team','leave','time','leave-entitlements']);
  expect(splitAreas('team','Dispatcher',team).daily.map(area=>area.slug)).toEqual(['dispatch','leave','resources','time']);
 });
 test('nothing gets lost and nothing stands twice',()=>{
  for(const role of ['Owner','HR','Dispatcher',undefined]){const {daily,more}=splitAreas('team',role,team);expect([...daily,...more].map(area=>area.slug).toSorted()).toEqual(team.map(area=>area.slug).toSorted());expect(daily).toHaveLength(4);}
 });
 test('areas a person may not open do not leave a gap',()=>{const allowed=team.filter(area=>!['dispatch','team'].includes(area.slug));expect(splitAreas('team','Owner',allowed).daily).toHaveLength(4);});
 test('a department without its own order keeps the order of the menu',()=>{expect(splitAreas('unknown','Owner',team).daily).toEqual(team.slice(0,4));});
});

describe('targets on the phone',()=>{
 test('three per role, only what is allowed',()=>{
  expect(phoneTargets('Workshop',permission=>['orders','inventory','time'].includes(permission)).map(target=>target.href)).toEqual(['/orders','/stock','/time']);
  expect(phoneTargets('Office',()=>false).map(target=>target.href)).toEqual(['/account']);
 });
 test('every menu entry names a page once',()=>{for(const group of areaGroups){const slugs=group.items.map(item=>item.slug);expect(new Set(slugs).size).toBe(slugs.length);}});
});
