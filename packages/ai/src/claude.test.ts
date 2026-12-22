import {describe,it,expect} from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {assertCompleted,claudeClient,claudeSchema,providerFailure} from './claude.js';

describe('Claude client configuration',()=>{
 it('sends the workspace of an organization-wide key on every request and rejects malformed IDs',()=>{
  const client=claudeClient('sk-ant-synthetic-key-for-tests',1000,'wrkspc_011CZkZaBF1tNoB5wlCeusgy') as any;
  expect(client._options.defaultHeaders).toEqual({'anthropic-workspace-id':'wrkspc_011CZkZaBF1tNoB5wlCeusgy'});
  expect((claudeClient('sk-ant-synthetic-key-for-tests',1000) as any)._options.defaultHeaders).toBeUndefined();
  expect(()=>claudeClient('sk-ant-synthetic-key-for-tests',1000,'default')).toThrow(/wrkspc_/);
 });
 it('explains a missing workspace and missing credits instead of a generic provider error',()=>{
  const error=(message:string,status=400)=>Anthropic.APIError.generate(status,{type:'error',error:{type:'invalid_request_error',message}},message,new Headers());
  expect(providerFailure(error('This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header'))?.code).toBe('AI_PROVIDER_WORKSPACE');
  expect(providerFailure(error('Your credit balance is too low to access the Anthropic API.'))?.code).toBe('AI_PROVIDER_CREDITS');
  expect(providerFailure(error('This model requires 30-day data retention for your organization'))).toMatchObject({code:'AI_PROVIDER_RETENTION',message:expect.stringMatching(/30 Tagen.*Sonnet 5\.6/)});
  expect(providerFailure(error('overloaded',529))?.code).toBe('AI_PROVIDER_BUSY');
  expect(providerFailure(new Error('network'))).toBeNull();
 });
 it('explains every provider failure in plain German with a next step and without provider jargon up front',()=>{
  const error=(status:number,message='failure')=>Anthropic.APIError.generate(status,{type:'error',error:{type:'api_error',message}},message,new Headers());
  for(const status of [401,403,404,400,413,429,500,503,529]){
   const failure=providerFailure(error(status))!;
   expect(failure,String(status)).not.toBeNull();
   // The first sentence is for the person at the desk: no product names, keys or English terms.
   expect(failure.message.split(/(?<=[.:]) /)[0],String(status)).not.toMatch(/Claude|API|Console|Workspace|Token/);
   expect(failure.message,String(status)).toMatch(/Bitte|Wählen Sie/);
  }
  // A server-side fault is a request the API did not process: it is released instead of staying reserved.
  expect(providerFailure(error(500))?.code).toBe('AI_PROVIDER_UNAVAILABLE');
  expect(providerFailure(error(504))).toBeNull();
 });
 it('names what to do after a refusal, a truncated answer or an oversized request',()=>{
  const message=(stop_reason:string)=>({stop_reason,content:[]}) as any;
  expect(()=>assertCompleted(message('refusal'))).toThrow(/nichts geändert.*eigenen Worten/);
  expect(()=>assertCompleted(message('max_tokens'))).toThrow(/zu lang.*kleinere Schritte/);
  expect(()=>assertCompleted(message('model_context_window_exceeded'))).toThrow(/weniger Unterlagen/);
  // Output that never matched the schema must not be parsed, and none of its tool calls may run.
  expect(()=>assertCompleted(message('schema_enforcement_failed'))).toThrow(/nichts geändert.*noch einmal/);
  expect(assertCompleted(message('end_turn')).stop_reason).toBe('end_turn');
 });
 it('reduces schemas to the structured-output subset',()=>{
  expect(claudeSchema({type:'object',properties:{a:{type:['string','null'],maxLength:4},b:{type:'array',items:{type:'string',pattern:'x'},maxItems:2}},required:['a','b']}))
   .toEqual({type:'object',properties:{a:{anyOf:[{type:'string'},{type:'null'}]},b:{type:'array',items:{type:'string'}}},required:['a','b'],additionalProperties:false});
 });
});
