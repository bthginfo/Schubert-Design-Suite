/** What a history entry is about; decides its mark in the timeline. */
export type HistoryKind = 'order' | 'offer' | 'plan' | 'material' | 'work' | 'acceptance' | 'invoice' | 'message' | 'document' | 'task' | 'contact';
/** One thing that happened, will happen, or was said. Titles are finished words, never command names. */
export type HistoryEntry = {
  id: string; at: string; kind: HistoryKind; title: string;
  detail?: string; actor?: string; href?: string;
  /** End of a visit; entries with an end stand for a stretch of time, not for a click. */
  ends?: string;
  /** Open work with a day until which it should be done; `at` then only means that day. */
  due?: boolean;
  /** Said or done by the customer. */
  customer?: boolean;
  /** Something ended or was undone. */
  stopped?: boolean;
  /** How often the same thing happened in a row. */
  times?: number;
  /** Several things to which the same was done in a row; the title then counts them. */
  items?: Array<{ name: string; href?: string }>;
};
/** Place of an order with what has to be observed there. Missing parts are simply absent. */
export type RecordPlace = {
  site?: { id: string; name: string; address: string };
  grave?: { id: string; name: string; number: string | null; kind: string | null; until: string | null; permit: boolean };
  cemetery?: { id: string; name: string; city: string | null; administration: string | null; source: string | null; checkBy: string | null };
  person?: { id: string; name: string; phone: string | null; email: string | null; address: string };
  map: string | null;
  readable: { sites: boolean; graves: boolean; cemeteries: boolean };
};
