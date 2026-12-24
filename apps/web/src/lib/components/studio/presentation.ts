import { surfaceFinishLabel, type DesignSnapshot } from '@schubert/contracts';
import { contourBounds, lengthLabel, measureValue, rectangularRoomSize, sharedRoomHeightMeasureId } from '@schubert/geometry';
import type { CameraAction } from './camera-navigation.ts';
import { shownStone } from './plan-look.ts';

/**
 * What a customer sees when a plan is presented: the piece itself, its lettering, its stone and its measures.
 * Open checks, sources and internal notes are never part of it.
 */
export type Slide = { key: 'look' | 'around' | 'text' | 'stone' | 'measures' | 'next'; label: string; /** Seen in the room; everything else is a page of its own. */ action?: CameraAction };
export type ShownStone = { id: string; material: any; name: string; finish: string | null; finishName: string; origin: string; parts: string[] };
export type ShownMeasure = { label: string; words: string };
type Unit = 'mm' | 'cm' | 'm';

export function presentedStones(snapshot: DesignSnapshot, materials: any[]): ShownStone[] {
  const stones = new Map<string, ShownStone>();
  for (const element of snapshot.elements) {
    if (element.phase !== 'planned') continue;
    const shown = shownStone(element), material = shown?.materialId ? materials.find(item => item.id === shown.materialId) : null; if (!shown || !material) continue;
    const key = shown.materialId + '|' + (shown.finish ?? ''), known = stones.get(key); if (known) { if (!known.parts.includes(element.label)) known.parts.push(element.label); continue; }
    stones.set(key, { id: key, material, name: String(material.name ?? 'Ohne Bezeichnung').replace(/\s*·\s*Katalogreferenz$/, ''), finish: shown.finish, finishName: shown.finish ? surfaceFinishLabel(shown.finish as any) ?? '' : '', origin: [material.properties?.stoneType, material.properties?.origin].filter(Boolean).join(', '), parts: [element.label] });
  }
  return [...stones.values()];
}

/** Outer measures of every planned piece, or the clear measures of the room. A measure nobody has set yet is left out, never guessed. */
export function presentedMeasures(snapshot: DesignSnapshot, unit: Unit): ShownMeasure[] {
  const words = (values: (string | number | null | undefined)[]) => values.every(value => value !== null && value !== undefined && Number(value) > 0) ? values.map(value => lengthLabel(String(value), unit)).join(' × ') + ' ' + unit : '';
  return snapshot.elements.flatMap(element => {
    if (element.phase === 'demolition') return [];
    if (element.kind === 'room') { const size = rectangularRoomSize(snapshot, element.id), height = sharedRoomHeightMeasureId(snapshot, element.id), text = size ? words([size.widthMm, size.depthMm]) : '', high = height ? words([measureValue(snapshot, height)]) : ''; return text ? [{ label: element.label, words: text + (high ? ', ' + high + ' hoch' : '') }] : []; }
    if (element.kind !== 'stone_piece') return [];
    const box = contourBounds(element.finishedContour), text = words([Math.round((Number(box.maxX) - Number(box.minX)) * 10) / 10, Math.round((Number(box.maxY) - Number(box.minY)) * 10) / 10, measureValue(snapshot, element.thicknessMeasureId)]);
    return text ? [{ label: element.label.replace(/ · [\d.,]+ × .*$/, ''), words: text }] : [];
  });
}

export function presentationSlides(snapshot: DesignSnapshot, stones: ShownStone[], measures: ShownMeasure[], actions: boolean): Slide[] {
  const memorial = snapshot.kind === 'memorial', lettered = snapshot.elements.some(element => element.kind === 'inscription' && element.phase !== 'demolition' && element.exactText.trim());
  return [
    { key: 'look', label: memorial ? 'Von vorn' : 'Im Raum', action: memorial ? 'front' : 'inside' }, { key: 'around', label: memorial ? 'Räumlich' : 'Von oben', action: 'overview' },
    ...(lettered && memorial ? [{ key: 'text' as const, label: 'Inschrift', action: 'detail' as const }] : []), ...(stones.length ? [{ key: 'stone' as const, label: stones.length === 1 ? 'Stein' : 'Steine' }] : []),
    ...(measures.length ? [{ key: 'measures' as const, label: 'Maße' }] : []), ...(actions ? [{ key: 'next' as const, label: 'Wie es weitergeht' }] : []),
  ];
}
