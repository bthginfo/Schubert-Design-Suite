import {mayRead,moduleBySlug,workspaces,type ActorContext,type WorkspaceArea} from '@schubert/contracts';
import {rows,ident,type DbClient} from '@schubert/db';
import {requireRule} from '@schubert/domain';
import {releasedPurchases} from './queries.js';
import {moneyStages} from './money-stages.js';

export async function workspaceOverview(db:DbClient,ctx:ActorContext,area:WorkspaceArea){
  const definition=workspaces[area];
  const allowed=definition.cards.flatMap(card=>{
    const module=moduleBySlug(card.slug);
    if(!module||!mayRead(ctx.permissions,module))return [];
    const open='open' in card&&card.open;
    const filter=(open?' AND open_amount<>0':'')+(card.slug==='suppliers'?' AND is_supplier':'')+(card.slug==='purchase-orders'&&!ctx.permissions.some(p=>p==='purchasing'||p==='purchasing.read')?releasedPurchases:'');
    return [{card,open,table:module.table,filter}];
  });
  requireRule(allowed.length,'FORBIDDEN','Dieser Arbeitsbereich ist für Ihren Zugang nicht freigegeben.',403);
  // One statement for all cards. Open items are grouped by currency because their amounts must never be added across currencies.
  const groups=await rows<{slug:string;state:string|null;count:number;amount:string|null}>(db,allowed.map(({card,open,table,filter})=>
    `SELECT '${card.slug}' slug,${open?'currency':'status'} state,count(*)::int count,${open?'sum(open_amount)::text':'NULL::text'} amount FROM ${ident(table)} WHERE (legal_entity_id=$1 OR legal_entity_id IS NULL)${filter} GROUP BY 2`).join(' UNION ALL ')+' ORDER BY 1,3 DESC,2',[ctx.legalEntityId]);
  const cards=allowed.map(({card,open})=>{
    const own=groups.filter(group=>group.slug===card.slug);
    return {...card,total:own.reduce((sum,group)=>sum+group.count,0),href:`/${card.slug}${open?'?status=open':''}`,
      states:open?[]:own.filter(group=>group.state).map(group=>({status:group.state!,count:group.count})),
      amounts:open?own.filter(group=>group.state).map(group=>({currency:group.state!,amount:group.amount!})):[]};
  });
  const extra=definition.extra.flatMap(slug=>{const module=moduleBySlug(slug);return module&&mayRead(ctx.permissions,module)?[{slug,label:module.label,href:'/'+slug}]:[];});
  return {title:definition.title,intro:definition.intro,cards,extra,money:area==='office'?await moneyStages(db,ctx):[]};
}
