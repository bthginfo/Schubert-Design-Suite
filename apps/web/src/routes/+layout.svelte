<script lang="ts">import '../app.css';import '#lib/styles/shell.css';import {page} from '$app/state';import {noteReceived} from '#lib/client/freshness.ts';import {pageTransitions} from '#lib/client/page-transitions.ts';let {children}=$props();pageTransitions();$effect.pre(()=>{void page.data;noteReceived();});</script>
{@render children()}
