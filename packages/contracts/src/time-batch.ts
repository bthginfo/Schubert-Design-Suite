import {z} from 'zod';
/** Most offline recordings one request may carry. The browser splits longer offline periods with the same number. */
export const TIME_BATCH_LIMIT=100;
export const timeBatchSchema=z.object({commands:z.array(z.record(z.string(),z.unknown())).min(1).max(TIME_BATCH_LIMIT)});
