import { planningProgress, type DesignSnapshot, type PlanningStep } from '@schubert/contracts';

export const planningSteps: PlanningStep[] = ['geometry', 'design', 'review', 'output'];

/** One sentence per step: what there is to do. Shown as a short hint at the step. */
export function stepHint(snapshot: DesignSnapshot, presetId: string | null, step: PlanningStep): string {
  const memorial = snapshot.kind === 'memorial', { preset } = planningProgress(snapshot, presetId);
  if (step === 'geometry') return preset.id === 'memorial_existing' ? 'Bekannte Bestandsmaße und Unterlagen erfassen. Neue Beschriftung getrennt vom Bestand planen.'
    : !memorial && preset.firstElement === 'stone_piece' ? 'Länge, Tiefe, Materialstärke und Einbaubezüge des Bauteils erfassen.'
    : memorial ? 'Form, Außenmaße und Material des Steins festlegen.'
    : 'Innenmaße und Öffnungen erfassen. Die Zeichnung zeigt die lichten Innenmaße des Raums.';
  if (step === 'design') return memorial ? 'Wörtlichen Text gestalten. Einfassung und Zubehör ergänzen.' : 'Natursteinbauteile, Oberflächen, Kanten und Ausschnitte planen.';
  if (step === 'review') return memorial ? 'Maße, Inschrift und offene Nachweise am aktuellen Stand prüfen.' : 'Maße, Anschlüsse und offene Nachweise am aktuellen Stand prüfen.';
  return 'Planungs-PDF, Stückliste oder eine Kundenvisualisierung vorbereiten.';
}

/** Short, step-bound question for the assistant. It only proposes; changes are applied in the studio. */
export function stepQuestion(snapshot: DesignSnapshot, presetId: string | null, step: PlanningStep): string {
  const memorial = snapshot.kind === 'memorial', { preset } = planningProgress(snapshot, presetId);
  if (step === 'geometry') return preset.id === 'memorial_existing' ? 'Welche Bestandsmaße oder Unterlagen fehlen noch? Vorhandene Schrift bleibt unverändert.'
    : !memorial && preset.firstElement === 'stone_piece' ? 'Welche Angaben zu Länge, Tiefe, Stärke oder Einbau fehlen noch?'
    : memorial ? 'Welche Angaben zu Steinform und Maßen fehlen noch?'
    : 'Welche Raummaße, Wandstärken oder Öffnungen fehlen noch?';
  if (step === 'design') return memorial ? 'Schlage eine Gestaltung für die Inschrift vor. Namen, Daten und Zeilen bleiben exakt.' : 'Welche Angaben zu Material, Kanten oder Ausschnitten fehlen noch?';
  if (step === 'review') return 'Erkläre die offenen Punkte der Prüfliste nach Dringlichkeit. Nichts ändern.';
  return 'Was sollte die Kundenpräsentation enthalten? Nichts ändern.';
}

/** Compact step word, always a part of the full label (e.g. „Maße“ of „Stein & Maße“). */
export function shortStep(step: PlanningStep, label: string): string {
  const parts = label.split(' & ');
  return parts.length < 2 ? label : step === 'geometry' ? parts[1]! : parts[0]!;
}
