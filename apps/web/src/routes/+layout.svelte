<script lang="ts">import '../app.css';import '#lib/styles/shell.css';import {pageTransitions} from '#lib/client/page-transitions.ts';let {children}=$props();pageTransitions();</script>
{@render children()}
