import {randomUUID} from 'node:crypto';
import {hashPassword} from 'better-auth/crypto';
import type {PoolClient} from 'pg';
import {requireRule} from '@schubert/domain';

export type FirstSetup={name:string;email:string;password:string;companyName:string};

/**
 * Creates the first management account of a prepared, still empty company. Runs in the caller's transaction.
 * Tenant and company come from the prepared base record, never from the form; both have to be in the database
 * context, because row level security checks the company of every inserted personnel record.
 */
export async function completeFirstSetup(db:PoolClient,input:FirstSetup):Promise<{userId:string}>{
 const state=(await db.query('SELECT * FROM bootstrap_state WHERE id=1 FOR UPDATE')).rows[0];
 requireRule(state?.legal_entity_id,'SETUP_UNPREPARED','Der Server ist noch nicht vorbereitet. Es fehlen die Grunddaten.',503);
 requireRule(!state.completed,'SETUP_COMPLETED','Die Ersteinrichtung ist bereits abgeschlossen.',409);
 await db.query("SELECT set_config('app.tenant_id',$1,true),set_config('app.legal_entity_id',$2,true)",[state.tenant_id,state.legal_entity_id]);
 const userId=randomUUID(),employeeId=randomUUID();
 await db.query('INSERT INTO "user"(id,name,email,tenant_id)VALUES($1,$2,$3,$4)',[userId,input.name,input.email.toLowerCase(),state.tenant_id]);
 await db.query(`INSERT INTO account(id,"accountId","providerId","userId",password)VALUES($1,$2,'credential',$2,$3)`,[randomUUID(),userId,await hashPassword(input.password)]);
 await db.query("INSERT INTO employees(id,tenant_id,legal_entity_id,name,user_id,status)VALUES($1,$2,$3,$4,$5,'active')",[employeeId,state.tenant_id,state.legal_entity_id,input.name,userId]);
 await db.query("INSERT INTO memberships(tenant_id,legal_entity_id,user_id,employee_id,role,permissions,active,status)VALUES($1,$2,$3,$4,'Owner','{}',true,'active')",[state.tenant_id,state.legal_entity_id,userId,employeeId]);
 const tenant=await db.query('UPDATE tenants SET name=$1 WHERE id=$2',[input.companyName,state.tenant_id]),company=await db.query('UPDATE legal_entities SET name=$1 WHERE id=$2',[input.companyName,state.legal_entity_id]);
 requireRule(tenant.rowCount===1&&company.rowCount===1,'SETUP_UNPREPARED','Der Server ist noch nicht vorbereitet. Es fehlen die Grunddaten.',503);
 await db.query('UPDATE bootstrap_state SET completed=true WHERE id=1');
 return {userId};
}
