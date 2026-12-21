import type {Row} from './types.ts';
const difference=(left:unknown,right:unknown)=>Math.round((Number(left)-Number(right))*1e6)/1e6;
const present=(value:unknown)=>value!==null&&value!==undefined&&value!=='';
export type CountBasis={/** Book stock the count is compared with. */book:string;/** Booked movement between preparing the count and that moment. */moved:number;/** Counted minus book stock; null while nothing is confirmed. */deviation:number|null;counted:boolean};
/**
 * The count is compared with the book stock of its own moment, not with the prepared one. Until a count is recorded that is the
 * current book stock. Blind counts carry no book figures, so there is nothing to show; older receipts without a figure use the prepared stock.
 */
export function countBasis(line:Row,observations:Row[],running=true):CountBasis|null{
  if(!present(line.expected_quantity))return null;
  const confirmed=observations.find(item=>item.id===line.resolved_observation_id);
  const counted=!!confirmed&&present(line.counted_quantity);
  const book=counted?confirmed.book_quantity??line.expected_quantity:running&&present(line.current_quantity)?line.current_quantity:line.expected_quantity;
  return {book:String(book),moved:difference(book,line.expected_quantity),deviation:counted?difference(line.counted_quantity,book):null,counted};
}
