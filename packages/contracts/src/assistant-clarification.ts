import { z } from "zod";
export const assistantClarificationSchema = z
  .strictObject({
    question: z.string().trim().min(1).max(1000),
    kind: z.enum(["text", "length", "choice", "material"]),
    options: z.array(z.string().trim().min(1).max(200)).max(6),
  })
  .refine(
    (v) => v.kind !== "choice" || v.options.length >= 2,
    "Eine Auswahl braucht mindestens zwei Antworten.",
  );
export type AssistantClarification = z.infer<
  typeof assistantClarificationSchema
>;
export const clarificationOutputFormat = {
  type: "array",
  maxItems: 20,
  items: {
    type: "object",
    properties: {
      question: { type: "string" },
      kind: { type: "string", enum: ["text", "length", "choice", "material"] },
      options: { type: "array", items: { type: "string" }, maxItems: 6 },
    },
    required: ["question", "kind", "options"],
    additionalProperties: false,
  },
};
/** Controls only decorate an actual open question; they cannot add instructions or actions. */
export function clarificationControls(
  questions: string[],
  supplied: unknown,
): AssistantClarification[] {
  const parsed = z
    .array(assistantClarificationSchema)
    .max(20)
    .safeParse(supplied);
  return questions
    .slice(0, 20)
    .map((question) =>
      parsed.success
        ? (parsed.data.find((field) => field.question === question) ?? {
            question,
            kind: "text" as const,
            options: [],
          })
        : { question, kind: "text" as const, options: [] },
    );
}
export const clarificationInstructions = `# Rückfragen
Frage nur nach Angaben, ohne die genau diese Aufgabe nicht möglich ist, und höchstens drei auf einmal. Was in Kontext, Nachricht oder Skizze steht, ist beantwortet. Gestaltungsfragen entscheidest du selbst mit einem bearbeitbaren Vorschlag; * für Geburt und † für Tod brauchen keine Bestätigung.
Jede Rückfrage steht in missingInputs und wortgleich als question in clarifications, damit die Person sie direkt beantworten kann:
- length: genau ein Längenmaß, nie eine ganze Maßgruppe.
- material: eine echte Materialauswahl; keine Produkte oder Katalogkennungen erfinden.
- choice: eine fachliche Entscheidung mit 2 bis 6 kurzen Antworten in options. Optionen sind Antworten, keine Aktionen.
- text: alles andere.
Außer bei choice bleibt options leer.`;
