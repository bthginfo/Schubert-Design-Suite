import {describe,expect,it} from 'vitest';
import {emptyMeasures,memorialChoices,startValues} from '#lib/components/studio/start-draft.ts';
import {offerStart,openStart} from './studio-start.ts';

const asked=(query:string)=>new URL('https://test.invalid/studio/neu?'+query).searchParams;
const typed=startValues(memorialChoices.find(choice=>choice.key==='round_arch')!,{...emptyMeasures(),width:'700',height:'1000',thickness:'160'});

describe('from the start page into the new plan',()=>{
  it('hands shape and measures to the first part of exactly this plan, once',()=>{
    offerStart('neu',typed);
    expect(openStart(asked('variant=v&start=1'),{projectId:'neu',empty:true})).toEqual({as:'first',values:typed});
    expect(typed).toMatchObject({shape:'round_arch',width:'700',height:'1000',thickness:'160',complete:true});
    expect(openStart(asked('variant=v&start=1'),{projectId:'neu',empty:true})).toEqual({as:'first',values:null});
  });
  it('never fills another plan with them',()=>{
    offerStart('neu',typed);
    expect(openStart(asked('start=1'),{projectId:'anderer',empty:true})).toEqual({as:'first',values:null});
  });
  it('asks nothing in a plan that has parts, or that is simply opened',()=>{
    offerStart('neu',typed);
    expect(openStart(asked('start=1'),{projectId:'neu',empty:false})).toBeNull();
    expect(openStart(asked('variant=v'),{projectId:'neu',empty:true})).toBeNull();
  });
  it('opens the original first when the plan is drawn over it',()=>{
    offerStart('neu',null);
    expect(openStart(asked('source=1'),{projectId:'neu',empty:true})).toEqual({as:'source',values:null});
  });
});
