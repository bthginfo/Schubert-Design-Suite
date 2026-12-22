import {one,withTenant} from '@schubert/db';
import {appearanceSchema,type ActorContext,type Appearance} from '@schubert/contracts';
import {assertVersion,requireRule} from '@schubert/domain';
import {register,type Runtime} from './core.js';

export async function saveAppearance(r:Runtime,value:Appearance,expectedVersion?:number){
 requireRule(r.ctx.actorType==='employee','FORBIDDEN','Die Darstellung gehört zu einem persönlichen internen Zugang.',403);
 await r.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['appearance:'+r.ctx.tenantId+':'+r.ctx.legalEntityId+':'+r.ctx.actorId]);
 const previous=await one<any>(r.db,'SELECT * FROM user_preferences WHERE actor_id=$1 FOR UPDATE',[r.ctx.actorId]);
 if(previous){assertVersion(previous.version,expectedVersion);return r.update('user_preferences',previous.id,value,previous.version);}
 requireRule(expectedVersion===undefined||expectedVersion===0,'VERSION_CONFLICT','Ihre Darstellung wurde zwischenzeitlich geändert. Bitte neu laden.',409);
 return r.insert('user_preferences',{...value,actor_id:r.ctx.actorId});
}
register('account.appearance.update','account.self',r=>saveAppearance(r,appearanceSchema.parse(r.payload),r.command.expectedVersion));

/** An unavailable page still belongs to the same workspace: it keeps the person's colours and the training notice. */
export async function errorPageSummary(ctx:ActorContext){
 try{
  const row=await withTenant(ctx,db=>one<any>(db,`SELECT (SELECT jsonb_build_object('id',id,'version',version,'accent',accent,'mode',mode) FROM user_preferences WHERE actor_id=$1) appearance,(SELECT training_mode FROM legal_entities WHERE id=$2) training`,[ctx.actorId,ctx.legalEntityId]));
  return {appearance:row?.appearance??undefined,trainingMode:row?.training??undefined};
 }catch{return {};}
}
