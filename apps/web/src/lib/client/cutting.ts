import { dec, slabAreaMm2 } from "@schubert/domain";
import type { Row } from "./types.ts";
import { canonicalNumber } from "./number-input.ts";

/** One part of a cut as it is typed. The area is entered in m² and sent in mm². */
export type CutPart = { key: string; name: string; kind: string; quantity: string; unit: string; area: string; width_mm: string; height_mm: string; thickness_mm: string; order_id: string };
const squareMetre = 1_000_000;
const positive = (value: unknown) => {
  const text = canonicalNumber(value);
  return text !== undefined && dec(text).gt(0) ? dec(text) : null;
};

export const emptyPart = (kind = ""): CutPart => ({ key: crypto.randomUUID(), name: "", kind, quantity: "1", unit: "piece", area: "", width_mm: "", height_mm: "", thickness_mm: "", order_id: "" });

/** Area that can be cut in mm²; the command uses the same rule. */
export const slabArea = (record?: Row): string | null => (record ? slabAreaMm2(record)?.toString() ?? null : null);

/** Area of one part in mm², null while it is unknown. An explicit area wins over width and length. */
export function partArea(part: CutPart): string | null {
  const area = positive(part.area);
  if (area) return area.mul(squareMetre).toString();
  const width = positive(part.width_mm), height = positive(part.height_mm);
  if (width && height) return width.mul(height).mul(part.unit === "piece" ? positive(part.quantity) ?? 1 : 1).toString();
  const quantity = part.unit === "m2" ? positive(part.quantity) : null;
  return quantity ? quantity.mul(squareMetre).toString() : null;
}

/** Remaining slab area in mm² after every part whose area is known; negative when more was entered than the slab has. */
export function cutRemainder(slab: string, parts: CutPart[]): string {
  return parts.reduce((left, part) => left.minus(partArea(part) ?? 0), dec(slab)).toString();
}

/** mm² as m² without rounding, so a remainder with half millimetres still balances. */
export const squareMetres = (area: string) => dec(area).div(squareMetre).toFixed();
export const formatArea = (area: string) => `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 }).format(Number(area) / squareMetre)} m²`;

/** Command payload. Every known area is sent explicitly, so several equal pieces count with their total area. */
export function cutPayload(parts: CutPart[]): Record<string, string>[] {
  return parts.map((part) => {
    const area = partArea(part);
    const row: Record<string, string> = { name: part.name.trim() || (part.kind === "scrap" ? "Verschnitt" : ""), kind: part.kind, quantity: canonicalNumber(part.quantity) ?? part.quantity, unit: part.unit };
    for (const key of ["width_mm", "height_mm", "thickness_mm"] as const) if (part[key].trim()) row[key] = canonicalNumber(part[key]) ?? part[key];
    if (area) row.area_mm2 = area;
    if (part.order_id) row.order_id = part.order_id;
    return row;
  });
}
