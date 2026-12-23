import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {readMigrations} from './maintenance.mjs';

/** Reads only. Throws when this release and the database do not belong together. */
export async function verifyRelease(db,sources){
 await db.query('BEGIN READ ONLY');
 try{
  // Every name list is ordered with this collation; without it each selection field would fail.
  const sorted=(await db.query(`SELECT array_agg(name ORDER BY name COLLATE "de-x-icu") names FROM (VALUES('Zeller'),('Ärmel'),('anna')) sample(name)`)).rows[0].names;
  if(sorted.join()!=='anna,Ärmel,Zeller')throw new Error('Unexpected German order: '+sorted.join());
  if(!(await db.query("SELECT has_table_privilege('schema_migrations','SELECT') ok")).rows[0].ok)throw new Error('The database does not show its migrations. Run the maintenance build of this release first.');
  const applied=new Map((await db.query('SELECT name,checksum FROM schema_migrations')).rows.map(row=>[row.name,row.checksum]));
  const missing=sources.filter(source=>!applied.has(source.name)).map(source=>source.name);
  if(missing.length)throw new Error('Migrations are missing in the database: '+missing.join(', ')+'. Run the maintenance build of this release first.');
  const changed=sources.filter(source=>applied.get(source.name)!==source.checksum).map(source=>source.name);
  if(changed.length)throw new Error('Applied migrations differ from this release: '+changed.join(', '));
  // Migrations only move forward, so an older release may still run on a newer database.
  return {verified:sources.length,newer:applied.size-sources.length};
 }finally{await db.query('ROLLBACK');}
}
/**
 * Runs inside the production build. A release that does not fit the live database stops here,
 * so the version already online stays online. Everywhere else there is nothing to compare and it passes.
 */
if(process.env.VERCEL_ENV==='production'&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.env.DATABASE_URL)throw new Error('The production build has no database connection to verify.');
 const url=process.env.DATABASE_URL,sources=await readMigrations('packages/db/migrations');
 if(!sources.length)throw new Error('The release contains no migrations to compare.');
 const db=new pg.Client({connectionString:url,ssl:/localhost|127\.0\.0\.1/.test(url)?undefined:{rejectUnauthorized:true},connectionTimeoutMillis:20000,query_timeout:20000});
 await db.connect();
 try{const result=await verifyRelease(db,sources);console.log(`Release database verified: German order available, ${result.verified} migrations applied${result.newer?`, ${result.newer} newer ones present`:''}.`);}finally{await db.end();}
}
