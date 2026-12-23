import assert from 'node:assert/strict';
import type pg from 'pg';
import {insertRestoredRows} from './restore-rows.js';

/** Recreates every table of a snapshot in a schema of its own and proves counts and foreign keys there. The caller owns the transaction. */
export async function restoreTables(db:pg.Client,schema:string,tables:Record<string,Record<string,unknown>[]>){
 assert.match(schema,/^restore_[a-f0-9]{32}$/);await db.query('CREATE SCHEMA "'+schema+'"');await db.query('SET LOCAL search_path="'+schema+'",public');
 const base=new Set((await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rows.map(row=>row.tablename)),names=Object.keys(tables);
 for(const name of names){assert.match(name,/^[a-z_][a-z0-9_]*$/);assert(base.has(name),'The snapshot names something that is not a table: '+name);await db.query(`CREATE TABLE "${schema}"."${name}"(LIKE public."${name}" INCLUDING ALL)`);}
 for(const name of names){const values=tables[name]!;await insertRestoredRows(db,schema,name,values);const count=(await db.query(`SELECT count(*)::int n FROM "${schema}"."${name}"`)).rows[0].n;assert.equal(count,values.length,'Restored table count differs: '+name);}
 const constraints=(await db.query("SELECT r.relname table_name,c.conname,pg_get_constraintdef(c.oid) definition FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND c.contype='f' AND r.relname=ANY($1::text[])",[names])).rows;
 for(const constraint of constraints){const definition=constraint.definition.replaceAll('REFERENCES public.','REFERENCES "'+schema+'".');await db.query(`ALTER TABLE "${schema}"."${constraint.table_name}" ADD CONSTRAINT "${constraint.conname}" ${definition}`);}
 return {tables:names.length,foreignKeys:constraints.length};
}
