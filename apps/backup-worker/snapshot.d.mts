export type Snapshot={schema:{name:string}[];tables:Record<string,Record<string,unknown>[]>;files:{storageKey:string;contentHash:string;byteLength:number}[];rowCount:number};
export function databaseSnapshot(input:{tenantId:string;legalEntityId:string;jobId:string;fencingToken:string;connection:string}):Promise<Snapshot>;
