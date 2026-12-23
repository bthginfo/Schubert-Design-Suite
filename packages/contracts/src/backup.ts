/** What the suite can prove about its independent copies. */
export type BackupStatus={configured:boolean;lastAt:string|null;records:number|null;files:number|null;changed:boolean;late:boolean;running:boolean;failedJob:string|null};
