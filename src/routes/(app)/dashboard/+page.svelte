<script lang="ts">
	import ActivityList from '#lib/components/ActivityList.svelte';
	import Charts from '#lib/components/Charts.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Filters from '#lib/components/Filters.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import Transactions from '#lib/components/Transactions.svelte';
	import { formatMoney } from '#lib/utils/money.ts';
	let { data } = $props();
	const count = (status: string) => data.company?.rows.filter((r) => r.status === status).length ?? 0;
</script>

{#snippet tile(label: string, value: string | number)}
	<div class="card p-3.5 md:p-4"><p class="text-xs font-medium text-subtle">{label}</p><p class="money mt-1 break-all text-lg font-semibold md:text-2xl">{value}</p></div>
{/snippet}

{#if data.platform}
	{@const p = data.platform}
	<PageHeader title="Platform dashboard" subtitle="All vendors"><a class="btn btn-primary" href="/vendors">Manage vendors</a></PageHeader>
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		{@render tile('Vendors', p.vendors)}{@render tile('Active vendors', p.active)}{@render tile('Users', p.users)}{@render tile('Projects', p.projects)}
		{@render tile('Customer payments', formatMoney(p.received))}{@render tile('Material cost', formatMoney(p.cost))}{@render tile('Selling value (expected)', formatMoney(p.selling))}
	</div>
	<section class="card">
		<h2 class="card-title pb-2">By vendor</h2>
		{#if !p.rows.length}<Empty title="No vendors yet" hint="Add the first vendor to get started." />{:else}
			<ul class="divide-y">{#each p.rows as v (v.id)}
				<li><a class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-muted md:px-5" href="/vendors/{v.id}">
					<span><span class="font-medium">{v.business_name}</span><span class="block text-xs text-subtle">{v.projects} projects</span></span>
					<span class="money text-right text-sm"><span class="text-success">{formatMoney(v.received)}</span><span class="block text-xs text-subtle">Cost {formatMoney(v.cost)}</span></span>
				</a></li>
			{/each}</ul>
		{/if}
	</section>
{:else if data.company}
	{@const c = data.company}
	<PageHeader title="Dashboard" subtitle={data.ctx.user.isVendorAdmin || data.ctx.user.isSuper ? 'All company projects' : 'Your assigned projects'} />
	<Filters projects={c.projects} status />
	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		{@render tile(data.ctx.user.isVendorAdmin || data.ctx.user.isSuper ? 'Total projects' : 'Assigned projects', c.rows.length)}
		{@render tile('Active', count('active'))}{@render tile('Completed', count('completed'))}
		{#if data.ctx.perms.includes('users.view')}{@render tile('Users', c.users)}{/if}
	</div>
	<Stats totals={c.totals} filtered={c.filtered} />
	<div class="grid gap-4 lg:grid-cols-2"><Charts trend={c.trend} /><Charts projects={c.rows} /></div>
	<section class="grid gap-2">
		<div class="flex items-center justify-between"><h2 class="text-sm font-semibold">Recent transactions</h2><a class="text-sm text-primary" href="/transactions">View all</a></div>
		<Transactions rows={c.recent} projects={c.projects} showProject />
	</section>
	{#if data.ctx.perms.includes('activities.view')}<section class="card"><h2 class="card-title">Recent activities</h2><ActivityList rows={c.activities} showProject /></section>{/if}
{/if}
