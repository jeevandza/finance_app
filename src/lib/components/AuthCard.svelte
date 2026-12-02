<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, subtitle, children }: { title: string; subtitle?: string; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · Vendor Ledger</title></svelte:head>
<main class="grid min-h-dvh place-items-center p-4">
	<div class="grid w-full max-w-sm gap-5">
		<div class="grid justify-items-center gap-2 text-center">
			<span class="grid size-12 place-items-center rounded-xl bg-primary text-xl font-bold text-on-primary">₹</span>
			<h1 class="text-xl font-semibold">{title}</h1>
			{#if subtitle}<p class="text-sm text-subtle">{subtitle}</p>{/if}
		</div>
		<div class="card p-5">{@render children()}</div>
	</div>
</main>
