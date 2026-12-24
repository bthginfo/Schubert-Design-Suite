<script lang="ts">
  import ClarificationField from './ClarificationField.svelte';
  import {clarificationControls} from '@schubert/contracts';
  import {plainReply} from '#lib/client/assistant.ts';
  import type { AssistantSkillUsage, AssistantReadToolUsage } from "@schubert/contracts";
  let {
    text,
    assumptions = [],
    missingInputs = [],
    skillsUsed = [],
    toolsUsed = [],
    clarifications=[],displayUnit='mm',allowMaterials=false,
    disabled = false,
    onfollowup,
    onanswersubmit,
  }: {
    text: string;
    assumptions?: string[];
    missingInputs?: string[];
    skillsUsed?: AssistantSkillUsage[];
    toolsUsed?: AssistantReadToolUsage[];
    clarifications?:unknown;displayUnit?:string;allowMaterials?:boolean;
    disabled?: boolean;
    onfollowup: (text: string) => void;
    onanswersubmit?: (text:string)=>Promise<boolean|void>|boolean|void;
  } = $props();
  const uid = $props.id();
  let answers: Record<number, string> = $state({});
  // Replies are plain text; stray Markdown marks of a model are not shown to people.
  const paragraphs = $derived(plainReply(text).split(/\n\s*\n/).filter(Boolean));
  const questions = $derived([...new Set(missingInputs)].slice(0, 20));
  let questionLimit=$state(3);
  const visibleQuestions=$derived(questions.slice(0,questionLimit));
  const fields=$derived(clarificationControls(questions,clarifications));
  let invalid:Record<number,boolean>=$state({});
  const unknown='Noch nicht bekannt. Bitte als offen behandeln.';
  const hasAnswers = $derived(!Object.values(invalid).some(Boolean)&&
    Object.values(answers).some((value) => value.trim()),
  );
  let answersSent=$state(false),answerSending=$state(false);
  async function prepare() {
    if(answerSending||answersSent||disabled)return;
    const reply = questions
      .flatMap((question, index) =>
        answers[index]?.trim() ? [question + "\n" + answers[index].trim()] : [],
      )
      .join("\n\n");
    if(!reply)return;
    const text="Zu Ihren Rückfragen:\n\n"+reply;
    if(onanswersubmit){answerSending=true;try{const result=await onanswersubmit(text);answersSent=result!==false;}finally{answerSending=false;}}else onfollowup(text);
  }
</script>

<div class="assistant-reply">
  <div class="reply-summary">
    {#each paragraphs as paragraph}<p>{paragraph}</p>{/each}
  </div>
  {#if questions.length}<section
      class="clarifications"
      aria-label="Offene Angaben beantworten"
    >
      <h4>Noch zu klären</h4>
      <p class="reply-hint">
        Beantworten Sie, was Sie schon wissen. „Antwort senden“ schickt Ihre Angaben direkt an die KI.
      </p>
      {#each visibleQuestions as question, index}<div class="clarification">
<label for={uid + "-question-" + index}>{question}</label>{#if answers[index]===unknown&&fields[index]?.kind!=='text'}<input id={uid+'-question-'+index} value={unknown} disabled/><button type="button" class="text-link" {disabled} onclick={()=>{answers[index]='';invalid[index]=false;}}>Angabe bearbeiten</button>{:else if fields[index]?.kind!=='text'&&(fields[index]?.kind!=='material'||allowMaterials)}<ClarificationField field={fields[index]} id={uid+'-question-'+index} {displayUnit} {disabled} onchange={value=>answers[index]=value} oninvalid={value=>invalid[index]=value}/>{:else}<textarea
            id={uid + "-question-" + index}
            rows="2"
            maxlength="1500"
            bind:value={answers[index]}
            {disabled}
            placeholder="Ihre Angabe – Maße bitte mit Einheit"
          ></textarea>{/if}<button
            type="button"
            class="text-link"
            {disabled}
            onclick={() =>
              (answers[index] =
                unknown,invalid[index]=false)}
            >Noch nicht bekannt</button
          >
        </div>{/each}{#if questions.length>questionLimit}<button type="button" class="text-link" {disabled} onclick={()=>questionLimit+=3}>Weitere Rückfragen anzeigen ({questions.length-questionLimit})</button>{/if}<button
        type="button"
        class="btn small"
        disabled={disabled || !hasAnswers || answerSending || answersSent}
        onclick={prepare}>{answersSent?'Antwort gesendet':answerSending?'Wird gesendet …':'Antwort senden'}</button
      >
      {#if answersSent}<button class="text-link" type="button" {disabled} onclick={()=>answersSent=false}>Antworten erneut bearbeiten</button>{/if}
    </section>{/if}
  {#if assumptions.length}<details class="reply-assumptions">
      <summary>Annahmen der KI ({assumptions.length})</summary>
      <p class="reply-hint">
        Diese Angaben sind nicht bestätigt. Prüfen oder korrigieren Sie sie.
      </p>
      <ul>
        {#each assumptions as assumption}<li>
            <span>{assumption}</span><button
              type="button"
              class="text-link"
              {disabled}
              aria-label={"Annahme korrigieren: " + assumption}
              onclick={() =>
                onfollowup(
                  "Die Annahme „" + assumption + "“ bitte korrigieren:\n",
                )}>Korrigieren</button
            >
          </li>{/each}
      </ul>
    </details>{/if}
  {#if toolsUsed.length}<details class="reply-skills reply-data">
      <summary>Datenabfragen ({toolsUsed.length})</summary>
      <ul>{#each toolsUsed as tool}<li><span>{tool.label}</span><small>{tool.cached ? 'Vorhandenes Ergebnis derselben Anfrage wiederverwendet' : tool.name === 'inspect_current_plan' ? 'Gespeicherten Planstand berechnet' : tool.resultItems + ' Treffer im Auszug'}</small></li>{/each}</ul>
      <p class="reply-hint">Die Treffer sind begrenzte Ausschnitte aus den für Sie freigegebenen Daten.</p>
    </details>{/if}
  {#if skillsUsed.length}<details class="reply-skills">
      <summary>Verwendete Fachhilfe</summary>
      <ul>
        {#each skillsUsed as skill (skill.id)}<li>
            <span>{skill.label}</span><small
              >Für Deutschland, Version {skill.version}</small
            >
          </li>{/each}
      </ul>
      <p class="reply-hint">
        Die KI hat diese Arbeitshilfe für Ihre Anfrage ausgewählt. Grundlage
        bleiben der übermittelte Stand und Ihre ausgewählten Unterlagen.
      </p>
    </details>{/if}
</div>

<style>
  .assistant-reply {
    white-space: normal;
  }
  .reply-summary p {
    max-width: 68ch;
    margin: 0 0 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  /* The answer itself comes first and stands out; the explanation follows. */
  .reply-summary p:first-child:not(:only-child) {
    font-size: var(--type-card, 1.0625rem);
    font-weight: 600;
    line-height: 1.5;
  }
  .reply-summary p:last-child {
    margin-bottom: 0;
  }
  .clarifications {
    margin-top: 16px;
    padding: 16px;
    border-radius: var(--radius-control);
    background: var(--well);
    box-shadow: var(--pressed);
  }
  h4 {
    font-size: 1rem;
    margin: 0 0 6px;
    font-weight: 600;
  }
  .reply-hint {
    font-size: var(--type-note);
    line-height: 1.55;
    color: var(--muted);
    margin: 0 0 12px;
  }
  .clarification {
    margin: 14px 0;
  }
  .clarification label {
    display: block;
    font-weight: 500;
    line-height: 1.5;
    margin-bottom: 7px;
  }
  .clarification textarea {
    width: 100%;
    min-height: 64px;
    padding: 9px 11px;
    background: var(--input-surface);
    border: 1px solid var(--field-edge);
    border-radius: var(--radius-control);
    font: inherit;
    font-size: 1rem;
    line-height: 1.6;
    color: var(--ink);
    resize: vertical;
  }
  .clarification .text-link {
    min-height: 44px;
    font-size: var(--type-note);
    margin-top: 3px;
  }
  .reply-assumptions {
    margin-top: 14px;
    font-size: var(--type-note);
    line-height: 1.7;
  }
  .reply-skills {
    margin-top: 10px;
    font-size: var(--type-note);
    line-height: 1.7;
    color: var(--muted);
  }
  .reply-skills summary {
    min-height: 44px;
    display: list-item;
    padding: 10px 0;
    cursor: pointer;
  }
  .reply-skills ul {
    padding-left: 18px;
    margin: 0 0 8px;
  }
  .reply-skills small {
    display: block;
    font-size: var(--type-note);
  }
  .reply-assumptions summary {
    min-height: 44px;
    cursor: pointer;
    color: var(--warning);
  }
  .reply-assumptions ul {
    padding-left: 18px;
    margin: 0 0 12px;
  }
  .reply-assumptions li {
    margin-bottom: 6px;
  }
  .reply-assumptions li > span {
    display: block;
  }
  .reply-assumptions li .text-link {
    min-height: 44px;
    font-size: var(--type-note);
  }
  @media (max-width: 760px) {
    .clarification textarea {
      font-size: 16px;
    }
    .clarification .text-link {
      min-height: 44px;
    }
    .clarifications > .btn {
      min-height: 44px;
      white-space: normal;
      width: 100%;
    }
  }
</style>
