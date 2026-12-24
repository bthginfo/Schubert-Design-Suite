<script lang="ts">
  import './part-forms.css';
  import type {DesignSnapshot, DesignElement, DesignOperation} from '@schubert/contracts';
  import {applyOperations} from '@schubert/geometry';
  import RoomWalls from './RoomWalls.svelte';
  /** Which walls surround this room. Nothing changes until the walls are taken over. */
  type Room = Extract<DesignElement, {kind: 'room'}>;
  let {snapshot, room, disabled = false, onchange}: {snapshot: DesignSnapshot; room: Room; disabled?: boolean; onchange: (operations: DesignOperation[]) => void} = $props();
  let draft: Room['boundary'] = $state([]), source = $state(''), error = $state('');
  $effect(() => { const key = room.id + JSON.stringify(room.boundary); if (source !== key) { source = key; draft = room.boundary.map(b => ({...b})); error = ''; } });
  const changed = $derived(JSON.stringify(draft) !== JSON.stringify(room.boundary));
  function apply() { error = ''; try { if (draft.length < 3 || draft.some(row => !row.wallId) || new Set(draft.map(row => row.wallId)).size !== draft.length) throw Error('Bitte mindestens drei verschiedene Wände wählen, einmal rund um den Raum.'); const operation: DesignOperation = {type: 'set_room_spec', elementId: room.id, boundary: draft.map(b => ({...b}))}; applyOperations(snapshot, [operation]); onchange([operation]); } catch (problem) { error = (problem as Error).message; } }
  function reset() { draft = room.boundary.map(b => ({...b})); error = ''; }
</script>
<section class="room-boundary part-form sheet"><RoomWalls {snapshot} bind:boundary={draft} {disabled}/>{#if error}<p class="message stop" role="alert">{error}</p>{/if}<div class="row"><button class="btn small primary" type="button" onclick={apply} disabled={disabled || !changed}>Wände übernehmen</button><button class="btn small" type="button" onclick={reset} disabled={disabled || !changed}>Zurücksetzen</button></div></section>
