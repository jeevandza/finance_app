<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import ActivityList from '#lib/components/ActivityList.svelte';
	import Charts from '#lib/components/Charts.svelte';
	import Filters from '#lib/components/Filters.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import ProjectForm from '#lib/components/ProjectForm.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import Transactions from '#lib/components/Transactions.svelte';
	import { formatDate } from '#lib/utils/format.ts';
	let { data } = $props();
	let editing = $state(false);
	const p = $derived(data.project);
	const has = (k: string) => data.ctx.perms.includes(k);
	const empty = $derived(!data.totals.material_count && !data.totals.payment_count);
	const details = $derived([['Customer', p.customer_name], ['Contact', p.customer_contact], ['Location', p.location], ['Start date', formatDate(p.start_date)],
		['Expected completion', formatDate(p.expected_completion_date)], ['Created by', p.created_by_name], ['Description', p.description]].filter(([, v]) => v));
</script>

<Filters />
<Stats totals={data.totals} filtered={data.filtered} />
<Charts trend={data.trend} />
<section class="grid gap-2"><h2 class="text-sm font-semibold">Recent transactions</h2>
	<Transactions rows={data.recent} projectId={p.id} closed={p.status === 'archived'} /></section>
{#if has('activities.view')}<section class="card"><h2 class="card-title">Recent activities</h2><ActivityList rows={data.activities} /></section>{/if}
<section class="card p-4 md:p-5">
	<div class="flex items-center justify-between gap-2"><h2 class="text-sm font-semibold">Project details</h2>{#if has('projects.edit')}<button class="btn btn-outline" onclick={() => (editing = true)}>Edit</button>{/if}</div>
	<dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">{#each details as [k, v]}<div><dt class="text-xs text-subtle">{k}</dt><dd class="break-words font-medium">{v}</dd></div>{/each}</dl>
	{#if has('projects.delete') && empty && !data.filtered}
		<ActionForm action="?/remove" confirm="Delete this project permanently?" class="mt-4 grid">{#snippet children({ pending })}<button class="btn btn-danger md:justify-self-start" disabled={pending}>Delete project</button>{/snippet}</ActionForm>
	{/if}
</section>
<Modal bind:open={editing} title="Edit project"><ProjectForm action="?/update" existing={p} ondone={() => (editing = false)} /></Modal>
