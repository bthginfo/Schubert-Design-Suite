import type {Client} from 'pg';
import type {Migration} from './maintenance.mjs';
export function verifyRelease(db:Client,sources:Migration[]):Promise<{verified:number;newer:number}>;
