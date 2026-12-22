import Anthropic from '@anthropic-ai/sdk';
import {DomainError} from '@schubert/domain';

/** Integration key of the text, vision and tool-use provider. Images and speech keep their own optional media connection. */
export const AI_PROVIDER = 'anthropic';
export const MEDIA_PROVIDER = 'openai';
/** The suite works with exactly two models: Sonnet for everyday work, Opus where a mistake is expensive. */
export const CLAUDE_SONNET = 'claude-sonnet-5-6';
export const CLAUDE_OPUS = 'claude-opus-5-6';
export const claudeModels = [CLAUDE_SONNET, CLAUDE_OPUS] as const;
export type ClaudeModel = (typeof claudeModels)[number];
export const isClaudeModel = (value: unknown): value is ClaudeModel => claudeModels.includes(value as ClaudeModel);
export const claudeModelNames: Readonly<Record<ClaudeModel, string>> = {[CLAUDE_SONNET]: 'Claude Sonnet 5.6', [CLAUDE_OPUS]: 'Claude Opus 5.6'};

export type ClaudeEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const claudeEfforts: readonly ClaudeEffort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
export type ClaudeRequest = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
export type ClaudeMessage = Anthropic.Beta.Messages.BetaMessage;
export type ClaudeTool = Anthropic.Beta.Messages.BetaTool;
export type ClaudeContentBlock = Anthropic.Beta.Messages.BetaContentBlockParam;

/** USD per million tokens as published for the Claude API. Cache writes use the 5-minute duration. */
export const claudeModelPrices: Readonly<Record<ClaudeModel, {input: string; output: string; cachedInput: string; cacheWrite: string}>> = {
  [CLAUDE_OPUS]: {input: '4', output: '20', cachedInput: '0.2', cacheWrite: '5'},
  [CLAUDE_SONNET]: {input: '2', output: '10', cachedInput: '0.1', cacheWrite: '2.5'},
};

export const workspaceIdPattern = /^wrkspc_[A-Za-z0-9]{8,64}$/;
export function claudeClient(apiKey?: string, timeout = 120000, workspaceId?: string) {
  apiKey ??= process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new DomainError('INTEGRATION_UNAVAILABLE', 'Die Claude-Verbindung ist noch nicht eingerichtet. Die übrigen Funktionen bleiben verfügbar.', 503);
  // Organization-wide keys must name the Workspace whose limits, credits and usage apply.
  workspaceId ||= process.env.ANTHROPIC_WORKSPACE_ID || undefined;
  if (workspaceId && !workspaceIdPattern.test(workspaceId))
    throw new DomainError('AI_PROVIDER_CONFIGURATION', 'Die Claude-Workspace-ID hat kein gültiges Format (wrkspc_…).', 503);
  // No silent paid retries. Overload responses are retried explicitly in claudeCall().
  return new Anthropic({apiKey, timeout, maxRetries: 0, ...(workspaceId ? {defaultHeaders: {'anthropic-workspace-id': workspaceId}} : {})});
}

/**
 * Structured outputs accept a subset of JSON Schema. Value constraints that the API does not
 * enforce are removed here and remain enforced by the application's zod schemas after parsing.
 */
const droppedKeywords = new Set(['minLength', 'maxLength', 'pattern', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties', 'format']);
export function claudeSchema(schema: unknown): any {
  if (Array.isArray(schema)) return schema.map(claudeSchema);
  if (!schema || typeof schema !== 'object') return schema;
  const source = schema as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (droppedKeywords.has(key)) continue;
    if (key === 'properties' && value && typeof value === 'object') {
      result.properties = Object.fromEntries(Object.entries(value).map(([name, property]) => [name, claudeSchema(property)]));
    } else result[key] = claudeSchema(value);
  }
  if (result.type === 'object' && result.additionalProperties === undefined) result.additionalProperties = false;
  // `type: ["string", "null"]` becomes an explicit union, which every structured-output model accepts.
  if (Array.isArray(result.type)) {
    const {type, ...rest} = result;
    const variants = (type as string[]).map(kind => kind === 'null' ? {type: 'null'} : claudeSchema({...rest, type: kind}));
    const shared = Object.fromEntries(Object.entries(rest).filter(([key]) => key === 'description' || key === 'title'));
    return {...shared, anyOf: variants};
  }
  return result;
}

export type FunctionDefinition = {name: string; description: string; parameters: Record<string, unknown>};
export function claudeTool(definition: FunctionDefinition): ClaudeTool {
  return {name: definition.name, description: definition.description, strict: true, input_schema: claudeSchema(definition.parameters) as ClaudeTool['input_schema']};
}

export function messageText(message: Pick<ClaudeMessage, 'content'>) {
  return message.content.filter((block): block is Anthropic.Beta.Messages.BetaTextBlock => block.type === 'text').map(block => block.text).join('');
}
export function toolUses(message: Pick<ClaudeMessage, 'content'>) {
  return message.content.filter((block): block is Anthropic.Beta.Messages.BetaToolUseBlock => block.type === 'tool_use');
}

/** Each model call either completes or names a concrete, non-retried reason in plain German with a next step. */
export function assertCompleted(message: ClaudeMessage) {
  if (message.stop_reason === 'refusal')
    throw new DomainError('AI_REFUSAL', 'Der Assistent hat diese Anfrage aus Sicherheitsgründen nicht beantwortet. Es wurde nichts geändert. Beschreiben Sie die Aufgabe bitte mit eigenen Worten und ohne Textpassagen aus fremden Unterlagen.', 422);
  if (message.stop_reason === 'model_context_window_exceeded')
    throw new DomainError('AI_CONTEXT', 'Die Anfrage enthält zu viele Daten auf einmal. Es wurde nichts geändert. Wählen Sie weniger Unterlagen oder einen kleineren Ausschnitt und senden Sie erneut.', 422);
  // Newer than the installed SDK types: the output never matched the schema. It must neither be parsed nor may its tool calls run.
  if ((message.stop_reason as string) === 'schema_enforcement_failed')
    throw new DomainError('AI_RESPONSE_INVALID', 'Die Antwort des Assistenten war nicht vollständig lesbar. Es wurde nichts geändert. Bitte senden Sie die Aufgabe noch einmal, am besten in kleineren Schritten.', 502);
  if (message.stop_reason === 'max_tokens' || message.stop_reason === 'pause_turn')
    throw new DomainError('AI_RESPONSE_INCOMPLETE', 'Die Antwort wurde zu lang und ist deshalb nicht vollständig angekommen. Es wurde nichts geändert und nichts erneut gestartet. Teilen Sie die Aufgabe bitte in kleinere Schritte, zum Beispiel erst die Maße und danach die Inschrift.', 502);
  return message;
}

/** An overloaded API answers 529 without processing the request; one bounded retry is not a paid repetition. */
export async function claudeCall<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof Anthropic.APIError) || error.status !== 529 || signal?.aborted) throw error;
    await new Promise(resolve => setTimeout(resolve, 1500));
    signal?.throwIfAborted();
    return run();
  }
}

export type ProviderFailure = {status: number; code: string; message: string};
const forAdmins = ' Bitte geben Sie der Administration Bescheid.';
/**
 * Translate provider errors into user-facing German states without exposing provider internals.
 * Each message first says in plain words what happened and what the person can do; the detail
 * for the administration follows. Every listed status is a request the API did not process.
 */
export function providerFailure(error: unknown): ProviderFailure | null {
  if (!(error instanceof Anthropic.APIError) || typeof error.status !== 'number') return null;
  const text = String((error as any).error?.error?.message ?? error.message ?? '');
  if (/credit balance is too low|billing/i.test(text))
    return {status: 402, code: 'AI_PROVIDER_CREDITS', message: 'Der Assistent ist gerade nicht nutzbar, weil das Guthaben beim KI-Anbieter aufgebraucht ist.' + forAdmins + ' Für die Administration: In der Claude Console unter Billing das Guthaben prüfen oder die API-Credits mit genau dieser Organisation verknüpfen.'};
  if (/scoped to a workspace|workspace-id header|valid workspace ID/i.test(text))
    return {status: 503, code: 'AI_PROVIDER_WORKSPACE', message: 'Der Assistent ist noch nicht fertig eingerichtet.' + forAdmins + ' Für die Administration: Dieser Claude-Schlüssel gilt für die ganze Organisation. Unter Administration → Integrationen → „Claude verbinden“ die Workspace-ID (wrkspc_…) eintragen oder einen Schlüssel aus einem Workspace verwenden.'};
  if (/data[- ]retention/i.test(text))
    return {status: 503, code: 'AI_PROVIDER_RETENTION', message: 'Der Assistent kann diese Aufgabe gerade nicht bearbeiten, weil eine Einstellung beim KI-Anbieter fehlt.' + forAdmins + ' Für die Administration: Claude Opus 5.6 setzt eine Datenaufbewahrung von 30 Tagen in der Claude Console voraus. Diese dort freigeben oder unter Administration → Integrationen für alle Aufgaben Claude Sonnet 5.6 wählen.'};
  if (error.status === 401 || error.status === 403)
    return {status: 503, code: 'AI_PROVIDER_CONFIGURATION', message: 'Der Assistent ist gerade nicht nutzbar, weil der Zugang zum KI-Anbieter abgelehnt wurde.' + forAdmins + ' Für die Administration: Unter Administration → Integrationen einen gültigen Claude-API-Schlüssel hinterlegen.'};
  if (error.status === 404)
    return {status: 503, code: 'AI_PROVIDER_CONFIGURATION', message: 'Der Assistent ist gerade nicht nutzbar, weil das eingestellte KI-Modell nicht verfügbar ist.' + forAdmins + ' Für die Administration: Das Modellprofil unter Administration → Integrationen prüfen.'};
  if (error.status === 429)
    return {status: 429, code: 'AI_PROVIDER_LIMIT', message: 'Gerade werden zu viele Anfragen gleichzeitig gestellt. Bitte warten Sie eine Minute und senden Sie dann erneut. Ihre Eingaben bleiben erhalten.'};
  if (error.status === 529)
    return {status: 503, code: 'AI_PROVIDER_BUSY', message: 'Der KI-Dienst ist gerade stark ausgelastet. Bitte senden Sie gleich noch einmal. Ihre Eingaben bleiben erhalten.'};
  if (error.status === 500 || error.status === 503)
    return {status: 503, code: 'AI_PROVIDER_UNAVAILABLE', message: 'Der KI-Dienst hat gerade eine Störung. Bitte versuchen Sie es in ein paar Minuten noch einmal. Ihre Eingaben bleiben erhalten.'};
  if (error.status === 413)
    return {status: 422, code: 'AI_CONTEXT', message: 'Die Anfrage ist zu groß. Wählen Sie weniger Unterlagen oder einen kleineren Ausschnitt und senden Sie erneut.'};
  if ([400, 422].includes(error.status))
    return {status: 503, code: 'AI_PROVIDER_CONFIGURATION', message: 'Der KI-Dienst hat die Anfrage nicht angenommen.' + forAdmins + ' Für die Administration: Modellprofil und Einstellungen unter Administration → Integrationen prüfen.'};
  return null;
}
