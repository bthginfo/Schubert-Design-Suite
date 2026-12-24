import {expect,it} from 'vitest';
import {awaitingData,noteReceived,noteSaved} from './freshness';

it('waits for data after saving until the page has received it',()=>{
 noteReceived(10);
 expect(awaitingData()).toBe(false);
 noteSaved(20);
 expect(awaitingData()).toBe(true);
 noteReceived(30);
 expect(awaitingData()).toBe(false);
 // A second save before the first reload arrives still waits.
 noteSaved(40);noteSaved(50);
 expect(awaitingData()).toBe(true);
 noteReceived(60);
 expect(awaitingData()).toBe(false);
});
