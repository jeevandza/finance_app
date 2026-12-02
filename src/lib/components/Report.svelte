<script lang="ts">
	import { page } from '$app/state';
	import Empty from './Empty.svelte';
	import Filters from './Filters.svelte';
	import Stats from './Stats.svelte';
	import Transactions from './Transactions.svelte';
	import { formatMoney } from '#lib/utils/money.ts';
	import type { Option, ProjectTotals, Totals, Txn } from '#lib/types.ts';

	let { data, projectId }: { data: { rows: ProjectTotals[]; totals: Totals; txns: Txn[]; projects: Option[]; from: string | null; to: string | null; truncated: boolean }; projectId?: string } = $props();
	const exportLink = (format: 'csv' | 'pdf') => {
		const q = new URLSearchParams(page.url.searchParams.toString());
		q.set('format', format);
		if (projectId) q.set('project', projectId);
		return `/export?${q}`;
	};
	const materials = $derived(data.txns.filter((t) => t.kind === 'material'));
	const payments = $derived(data.txns.filter((t) => t.kind === 'payment'));
</script>

<Filters projects={projectId ? undefined : data.projects} status={!projectId} />
<div class="flex gap-2">
	<a class="btn btn-outline flex-1 md:flex-none" href={exportLink('pdf')} data-sveltekit-reload download>Export PDF</a>
	<a class="btn btn-outline flex-1 md:flex-none" href={exportLink('csv')} data-sveltekit-reload download>Export CSV</a>
</div>
{#if data.truncated}<p class="text-sm text-warning">Only the latest 5,000 transactions are listed. Totals include everything. Narrow the dates to export all rows.</p>{/if}
<Stats totals={data.totals} filtered={!!(data.from || data.to)} />
{#if !projectId}
	<section class="card"><h2 class="card-title pb-2">Project-wise summary</h2>
		{#if !data.rows.length}<Empty title="No projects" />{:else}
			<ul class="divide-y">{#each data.rows as r (r.project_id)}
				<li class="grid grid-cols-2 gap-x-3 gap-y-1 px-4 py-3 text-sm md:grid-cols-6 md:px-5">
					<a class="col-span-2 font-medium hover:underline md:col-span-1" href="/projects/{r.project_id}">{r.project_name}</a>
					{#each [['Received', r.received], ['Cost', r.cost], ['Selling', r.selling], ['Exp. profit', r.profit], ['Cash', r.cash]] as [k, v]}
						{#if v != null}<span class="money"><span class="block text-xs text-subtle">{k}</span>{formatMoney(v)}</span>{/if}
					{/each}
				</li>
			{/each}</ul>
		{/if}
	</section>
{/if}
{#if data.totals.material_count !== null}<section class="grid gap-2"><h2 class="text-sm font-semibold">Material purchase history</h2><Transactions rows={materials} showProject={!projectId} addable={false} /></section>{/if}
{#if data.totals.payment_count !== null}<section class="grid gap-2"><h2 class="text-sm font-semibold">Customer payments</h2><Transactions rows={payments} showProject={!projectId} addable={false} /></section>{/if}
