import type {Client} from 'pg';
export type Migration={name:string;sql:string;checksum:string};
export type Release={tenantId:string;legalEntityId:string;lastMigration:string;unscopedTables:string[]};
export function readMigrations(folder:string):Promise<Migration[]>;
export function runMaintenance(db:Client,sources:Migration[],release:Release):Promise<{applied:string[];verified:number;createdTables:string[];changedCounts:Record<string,[number,number]>;records:number}>;
export function backupState(db:Client):Promise<{state:{status:string;last_snapshot_at:Date|null}|null;jobs:{status:string;last_error:string|null}[]}>;
export function ensureBackupReader(db:Client,secret:string):Promise<void>;
