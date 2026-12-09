import type {DesignElement} from '@schubert/contracts';

/** A dependent operation must never guess between several compatible objects. */
export function elementTargets(elements: readonly DesignElement[], kind: string): DesignElement[] {
  if (kind === 'opening') return elements.filter(element => element.kind === 'wall');
  if (kind === 'machining') return elements.filter(element => element.kind === 'stone_piece');
  if (kind === 'inscription' || kind === 'slope') {
    return elements.filter(element => element.kind === 'stone_piece' || element.kind === 'surface');
  }
  return [];
}

export function initialElementTarget(elements: readonly DesignElement[], kind: string, selectedId: string | null): string {
  const targets = elementTargets(elements, kind);
  if (targets.some(element => element.id === selectedId)) return selectedId!;
  if (targets.length === 1) return targets[0].id;
  // A stele on its Sockel: the inscription belongs on the one stone that is not a base.
  // Several steles, slabs or surfaces still need a deliberate choice.
  if (kind === 'inscription' && targets.every(element => element.kind === 'stone_piece')) {
    const stones = targets.filter(element => element.kind === 'stone_piece' && element.purpose !== 'base');
    if (stones.length === 1 && targets.length - stones.length >= 1) return stones[0].id;
  }
  return '';
}
