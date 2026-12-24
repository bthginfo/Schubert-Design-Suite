/** Where the money stands, from the first offer to the amount that is still missing. */
export type MoneyKey = 'offered' | 'ordered' | 'invoiced' | 'paid' | 'overdue';
export type MoneyEntry = {id: string; title: string | null; number: string | null; party: string | null; amount: string | null; currency: string | null; day: string | null; status: string | null};
/** A sum with the list it was counted from. `open` are entries without an amount. */
export type MoneyGroup = {href: string; count: number; open: number; sums: {currency: string; amount: string}[]};
/** `beside` is what stands right next to it: drafts, unassigned receipts, amounts that are not due yet. */
export type MoneyStage = MoneyGroup & {key: MoneyKey; slug: string; beside: MoneyGroup | null; entries: MoneyEntry[]};
