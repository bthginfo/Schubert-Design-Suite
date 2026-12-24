import {surfaceFinishes, type SurfaceFinishKey} from '@schubert/contracts';

/**
 * Pure rules of the slab store: what stands in the racks, in which scale, and which piece still comes out of which slab.
 * Slabs are rectangles of their recorded size. Nothing here invents a shape, a colour or a quantity.
 */
export type StoreReservation = {order_id: string; order_number: string | null; order_title: string | null; quantity: string};
export type StoreItem = {
  id: string; version: number; number: string | null; name: string; kind: string | null; status: string;
  quantity: string; reserved_quantity: string; unit: string | null; currency: string;
  width_mm: string | null; height_mm: string | null; thickness_mm: string | null; grain_direction: string | null;
  lot_number: string | null; defects: string | null; product_name: string | null; surface: string | null; location_id: string | null; location_name: string | null;
  photo_version_id: string | null; reservations: StoreReservation[] | null;
};
/** Millimetres. A slab stands on its long side, whatever was typed first. */
export type Size = {long: number; short: number};
export type Wish = {long: number; short: number; thick: string; place: string; free: boolean};
export const noWish: Wish = {long: 0, short: 0, thick: '', place: '', free: false};

const positive = (value: unknown) => { const number = Number(value); return Number.isFinite(number) && number > 0 ? number : 0; };
export const isSlab = (item: Pick<StoreItem, 'kind'>) => item.kind === 'slab' || item.kind === 'remnant';
export function sizeOf(item: Pick<StoreItem, 'width_mm' | 'height_mm'>): Size | null {
  const width = positive(item.width_mm), height = positive(item.height_mm);
  return width && height ? {long: Math.max(width, height), short: Math.min(width, height)} : null;
}
export const thickOf = (item: Pick<StoreItem, 'thickness_mm'>) => positive(item.thickness_mm) ? String(positive(item.thickness_mm)) : '';
/** A single slab is reserved as a whole, a quantity article in parts. */
export const isHeld = (item: Pick<StoreItem, 'reserved_quantity'>) => positive(item.reserved_quantity) > 0;

/** What a person types: „1200“, „1.200“, „120,5“. Everything else counts as not asked. */
export function typedLength(text: string): number {
  const plain = text.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  return /^\d+(?:\.\d+)?$/.test(plain) ? Number(plain) : 0;
}
/** A piece that fits at all also fits with its long side along the long side of the slab. */
export function fits(size: Size | null, wish: Pick<Wish, 'long' | 'short'>): boolean {
  const long = Math.max(wish.long, wish.short), short = Math.min(wish.long, wish.short);
  if (!long && !short) return true;
  return !!size && size.long >= long && size.short >= short;
}
export const asksForSize = (wish: Pick<Wish, 'long' | 'short'>) => wish.long > 0 || wish.short > 0;
export function matches(item: StoreItem, wish: Wish): boolean {
  return fits(sizeOf(item), wish) && (!wish.thick || thickOf(item) === wish.thick) && (!wish.place || item.location_id === wish.place) && (!wish.free || !isHeld(item));
}
const byName = new Intl.Collator('de', {numeric: true, sensitivity: 'base'});
/** Usually by stone and size. For a wanted piece the smallest slab that is large enough comes first, so remnants are used up before a whole slab is cut. */
export function arranged<T extends StoreItem>(items: T[], wish: Wish): T[] {
  const area = (item: T) => { const size = sizeOf(item); return size ? size.long * size.short : 0; };
  return items.filter(item => matches(item, wish)).sort((a, b) => asksForSize(wish)
    ? Number(isHeld(a)) - Number(isHeld(b)) || area(a) - area(b) || byName.compare(a.name, b.name)
    : byName.compare(stoneName(a), stoneName(b)) || area(b) - area(a) || byName.compare(a.id, b.id));
}

/** How a rack is divided: slabs side by side, air between them, room for the ruler and for the words below a small piece. */
export type RackLayout = {side: number; gap: number; ruler: number; least: number};
export const rackLayout = (width: number): RackLayout => width < 620 ? {side: 2, gap: 14, ruler: 0, least: width / 2} : {side: Math.max(2, Math.round(width / 380)), gap: 34, ruler: 38, least: 226};
/** Raw slabs are hardly ever longer than this, only steps and strips are. */
const LONGEST_SLAB = 3400;
/** One scale for everything on the page. Three of the longest slabs share a rack on a desk, two on a tablet and on the phone. */
export function sharedScale(items: StoreItem[], width: number): number {
  const {side, gap, ruler} = rackLayout(width), lengths = items.map(item => sizeOf(item)?.long ?? 0).filter(Boolean);
  // A single overlong strip must not shrink the whole store. It takes more room in its rack and still has to fit there.
  const longest = Math.max(1, ...lengths), measure = Math.max(...lengths.filter(length => length <= LONGEST_SLAB), 0) || longest;
  return Math.min(.16, (width - ruler - gap) / longest, Math.max(.02, (width - ruler - side * gap) / (side * measure)));
}
export type Cell<T> = {item: T; size: Size; width: number; height: number; cell: number; first: boolean; row: number; bay: number};
/** Places the slabs next to each other until a rack is full. Every cell knows the height of its rack, so all of them stand on one beam. */
export function racks<T extends StoreItem>(items: T[], width: number, scale: number): Cell<T>[] {
  const {gap, ruler, least} = rackLayout(width), cells: Cell<T>[] = [];
  let row: Cell<T>[] = [], used = ruler, index = 0;
  const close = (last: boolean) => {
    if (!row.length) return;
    // A full rack spreads its slabs evenly; the last one keeps them together at the left with a little more room for the words.
    const bay = Math.max(...row.map(cell => cell.height)), rest = Math.max(0, width - used), share = last ? Math.min(48, rest / row.length) : rest / row.length;
    row.forEach((cell, place) => { cell.bay = bay; cell.cell += share + (place === row.length - 1 ? rest - share * row.length : 0); });
    cells.push(...row); row = []; used = ruler;
  };
  for (const item of items) {
    const size = sizeOf(item);
    if (!size) continue;
    const slab = size.long * scale, cell = Math.min(width - ruler, Math.max(least, slab + gap));
    if (row.length && used + cell > width + .01) { close(false); index++; }
    row.push({item, size, width: slab, height: size.short * scale, cell, first: !row.length, row: index, bay: 0});
    used += cell;
  }
  close(true);
  return cells;
}

/** „Kalksteinplatte 2400 × 1200 × 30“: the size stands below in its own line. */
export function stoneName(item: Pick<StoreItem, 'name'>): string {
  return item.name.replace(/[\s,]*\b\d{2,5}\s*[×x]\s*\d{2,5}(?:\s*[×x]\s*\d{1,3})?(?:\s*(?:mm|cm))?\s*$/i, '').trim() || item.name;
}
const number = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 2}), length = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 1, useGrouping: false});
export const lengthText = (mm: number) => length.format(mm);
export const sizeText = (item: StoreItem) => { const size = sizeOf(item); return size ? `${lengthText(size.long)} × ${lengthText(size.short)} mm` : ''; };
export const thickText = (item: StoreItem) => thickOf(item) ? `${number.format(Number(thickOf(item)))} mm stark` : '';
/** „2400 × 1200 mm, 30 mm stark“ in one piece of text; a line only breaks after the comma. */
export const sizeLine = (item: StoreItem) => [sizeText(item), thickText(item)].filter(Boolean).map(part => part.replaceAll(' ', '\u00a0')).join(', ');
export const squareMetres = (item: StoreItem) => { const size = sizeOf(item); return size ? size.long * size.short / 1e6 : 0; };
/** Part of a slab was already taken without a cutting record: then the quantity is smaller than the outline. */
export function leftOver(item: StoreItem): string {
  const whole = squareMetres(item), there = Number(item.quantity);
  return item.unit === 'm2' && whole && there < whole - .02 ? `noch ${number.format(there)} von ${number.format(whole)} m²` : '';
}

const stems: [RegExp, SurfaceFinishKey][] = [[/polier/, 'polished'], [/satinier/, 'satin'], [/geleder|leather|geb[uü]rstet/, 'leathered'], [/geflammt/, 'flamed'], [/gestockt/, 'bush_hammered'], [/gestrahlt/, 'sandblasted'], [/scharriert/, 'chiselled'], [/gespitzt/, 'pointed'], [/bruchrau|bossiert/, 'rock_face'], [/spaltrau/, 'cleft'], [/ges[aä]gt/, 'sawn'], [/geschliffen|c\s?\d{2,3}\b/, 'honed']];
/** The finish as somebody wrote it into the name or the article. Not mentioned means not known. */
export function finishOf(item: Pick<StoreItem, 'name' | 'surface' | 'product_name'>): SurfaceFinishKey | null {
  for (const text of [item.name, item.surface, item.product_name]) {
    const words = (text ?? '').toLocaleLowerCase('de'), key = surfaceFinishes.find(finish => words.includes(finish.label.toLocaleLowerCase('de')))?.key ?? stems.find(([pattern]) => pattern.test(words))?.[1];
    if (key) return key;
  }
  return null;
}
/** The order a slab is waiting for, in as few words as possible. */
export function heldFor(item: StoreItem): string {
  const names = [...new Set((item.reservations ?? []).map(entry => entry.order_title || entry.order_number || '').filter(Boolean))];
  return names.length > 1 ? `${names[0]} und ${names.length - 1} weitere` : names[0] ?? '';
}
const slabs = (value: number) => value === 1 ? 'Eine Platte' : `${value} Platten`, remnants = (value: number, first: boolean) => value === 1 ? `${first ? 'Ein' : 'ein'} Reststück` : `${value} Reststücke`;
/** What a screen reader says for one slab: name, size, place and state in one go. */
export const spokenSlab = (item: StoreItem) => [stoneName(item), sizeText(item) || 'ohne Maße', thickText(item), item.location_name, isHeld(item) ? `reserviert${heldFor(item) ? ` für ${heldFor(item)}` : ''}` : 'frei', leftOver(item), item.defects].filter(Boolean).join(', ');
/** The line above the racks: what is there, or what is left of it for the wanted piece. */
export function storeSentence(all: StoreItem[], shown: StoreItem[], wish: Wish): string {
  const stock = all.filter(isSlab), found = shown.filter(isSlab), free = found.filter(item => !isHeld(item));
  if (!stock.length) return 'Noch keine Platte im Lager.';
  const area = `${number.format(free.reduce((sum, item) => sum + (item.unit === 'm2' ? Number(item.quantity) : squareMetres(item)), 0))} m² frei`;
  if (asksForSize(wish)) {
    if (!found.length) return 'Keine Platte ist groß genug.';
    const left = free.length === found.length ? '' : `, ${free.length || 'keine'} davon frei`;
    return `${found.length === 1 ? 'Eine Platte ist' : `${found.length} Platten sind`} groß genug${found.length === 1 && left ? ', aber reserviert' : left}.${found.length > 1 ? ' Die kleinste steht vorn.' : ''}`;
  }
  if (wish.thick || wish.place || wish.free) return found.length ? `${slabs(found.length)}, ${area}.` : 'Keine Platte passt zu dieser Auswahl.';
  const whole = stock.filter(item => item.kind === 'slab').length, rest = stock.length - whole;
  return `${[whole ? slabs(whole) : '', rest ? remnants(rest, !whole) : ''].filter(Boolean).join(' und ')}, ${area}.`;
}
