<script lang="ts">
	import type { Snippet } from 'svelte';
	let { label, error, hint, required = false, class: klass = '', children }: {
		label: string; error?: string; hint?: string; required?: boolean; class?: string; children: Snippet;
	} = $props();
</script>

<label class="grid content-start gap-1.5 {klass}">
	<span class="text-sm font-medium">{label}{#if required}<span class="text-expense"> *</span>{/if}</span>
	{@render children()}
	{#if error}<span class="text-xs text-expense">{error}</span>{:else if hint}<span class="text-xs text-subtle">{hint}</span>{/if}
</label>
