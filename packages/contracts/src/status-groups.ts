/**
 * Grouped status "in Arbeit" (`status=active`) per list. The dashboard counters, the list filter and
 * any client counting use this one definition, so a tile always leads to exactly the records it counted.
 * `except` names the finished states of modules whose working states are open ended.
 */
export type ActiveStatusGroup={only:readonly string[]}|{except:readonly string[]};
export const activeStatusGroups={
  orders:{except:['completed','cancelled','deleted']},
  quotes:{only:['draft','under_review','approved','published']},
  tasks:{only:['open','in_progress']},
  'purchase-orders':{only:['draft','approved','sent','supplier_confirmed','partially_received']},
  invoices:{only:['draft','validated']}
} as const satisfies Record<string,ActiveStatusGroup>;
export const activeStatusGroup=(slug:string):ActiveStatusGroup|undefined=>(activeStatusGroups as Record<string,ActiveStatusGroup>)[slug];
export function isActiveStatus(slug:string,status:string|null|undefined){const group=activeStatusGroup(slug);return !!group&&!!status&&('only' in group?group.only.includes(status):!group.except.includes(status));}
/** SQL condition for the group. All values are constants of this file, never input. */
export function activeStatusSql(slug:keyof typeof activeStatusGroups,column='status'){const group:ActiveStatusGroup=activeStatusGroups[slug],list=(values:readonly string[])=>values.map(value=>`'${value}'`).join(',');return 'only' in group?`${column} IN(${list(group.only)})`:`${column} NOT IN(${list(group.except)})`;}
