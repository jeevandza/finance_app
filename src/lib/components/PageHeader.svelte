<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, subtitle, children }: { title: string; subtitle?: string; children?: Snippet } = $props();
</script>

<svelte:head><title>{title} · Vendor Ledger</title></svelte:head>
<div class="flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<h1 class="break-words text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
		{#if subtitle}<p class="mt-1 text-sm text-subtle">{subtitle}</p>{/if}
	</div>
	{#if children}<div class="flex flex-wrap items-center gap-2">{@render children()}</div>{/if}
</div>
