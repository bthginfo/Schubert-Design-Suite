import pg from 'pg';

/**
 * Runs inside the production build and only reads. A release that does not fit the live database stops here,
 * so the version already online stays online. Everywhere else there is nothing to compare and it passes.
 */
if(process.env.VERCEL_ENV==='production'){
 if(!process.env.DATABASE_URL)throw new Error('The production build has no database connection to verify.');
 const url=process.env.DATABASE_URL,db=new pg.Client({connectionString:url,ssl:/localhost|127\.0\.0\.1/.test(url)?undefined:{rejectUnauthorized:true},connectionTimeoutMillis:20000,query_timeout:20000});
 await db.connect();
 try{
  await db.query('BEGIN READ ONLY');
  // Every name list is ordered with this collation; without it each selection field would fail.
  const sorted=(await db.query(`SELECT array_agg(name ORDER BY name COLLATE "de-x-icu") names FROM (VALUES('Zeller'),('Ärmel'),('anna')) sample(name)`)).rows[0].names;
  if(sorted.join()!=='anna,Ärmel,Zeller')throw new Error('Unexpected German order: '+sorted.join());
  await db.query('ROLLBACK');console.log('Release database verified: German order available.');
 }finally{await db.end();}
}
