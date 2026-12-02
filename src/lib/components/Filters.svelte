<script lang="ts">
	import { page } from '$app/state';
	import { PROJECT_STATUS, RANGES } from '#lib/utils/format.ts';
	import type { Option } from '#lib/types.ts';

	let { projects, status = false, search, kind = false }: { projects?: Option[]; status?: boolean; search?: string; kind?: boolean } = $props();
	const q = $derived(page.url.searchParams);
	let range = $derived(q.get('range') ?? 'all');
	const submit = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

<!-- Plain GET form: filters live in the URL, so they can be shared and survive refresh. -->
<form method="GET" data-sveltekit-keepfocus data-sveltekit-noscroll class="grid grid-cols-2 items-end gap-2 md:flex md:flex-wrap">
	{#if search}<input class="input col-span-2 md:w-64" type="search" name="q" value={q.get('q') ?? ''} placeholder={search} aria-label={search} />{/if}
	<select class="input md:w-48" name="range" aria-label="Date range" bind:value={range} onchange={(e) => range !== 'custom' && submit(e)}>
		{#each Object.entries(RANGES) as [k, label]}<option value={k}>{label}</option>{/each}
	</select>
	{#if projects}
		<select class="input md:w-52" name="project" aria-label="Project" value={q.get('project') ?? ''} onchange={submit}>
			<option value="">All projects</option>
			{#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
		</select>
	{/if}
	{#if status}
		<select class="input md:w-40" name="status" aria-label="Project status" value={q.get('status') ?? ''} onchange={submit}>
			<option value="">All statuses</option>
			{#each Object.entries(PROJECT_STATUS) as [k, label]}<option value={k}>{label}</option>{/each}
		</select>
	{/if}
	{#if kind}
		<select class="input md:w-40" name="kind" aria-label="Type" value={q.get('kind') ?? ''} onchange={submit}>
			<option value="">All types</option><option value="material">Materials</option><option value="payment">Payments</option>
		</select>
	{/if}
	{#if range === 'custom'}
		<label class="grid gap-1 text-xs text-subtle">From<input class="input" type="date" name="from" value={q.get('from') ?? ''} /></label>
		<label class="grid gap-1 text-xs text-subtle">To<input class="input" type="date" name="to" value={q.get('to') ?? ''} /></label>
	{/if}
	{#if range === 'custom' || search}<button class="btn btn-outline col-span-2">Apply</button>{/if}
</form>
