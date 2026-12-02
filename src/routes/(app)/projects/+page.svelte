<script lang="ts">
	import { page } from '$app/state';
	import Empty from '#lib/components/Empty.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ProjectForm from '#lib/components/ProjectForm.svelte';
	import { formatDate, PROJECT_STATUS } from '#lib/utils/format.ts';
	import { formatMoney, isNegative } from '#lib/utils/money.ts';
	let { data } = $props();
	let adding = $state(false);
	const byId = $derived(new Map(data.totals.map((t) => [t.project_id, t])));
	const canCreate = $derived(data.ctx.perms.includes('projects.create'));
</script>

<PageHeader title="Projects">{#if canCreate}<button class="btn btn-primary" onclick={() => (adding = true)}>New project</button>{/if}</PageHeader>
<form method="GET" class="grid grid-cols-[1fr_auto] gap-2 md:flex" data-sveltekit-keepfocus>
	<input class="input col-span-2 md:w-72" type="search" name="q" value={page.url.searchParams.get('q') ?? ''} placeholder="Search name, customer, location" aria-label="Search projects" />
	<select class="input md:w-44" name="status" aria-label="Status" value={page.url.searchParams.get('status') ?? ''} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
		<option value="">All statuses</option>{#each Object.entries(PROJECT_STATUS) as [k, v]}<option value={k}>{v}</option>{/each}
	</select>
	<button class="btn btn-outline h-12 md:h-9">Search</button>
</form>
{#if !data.projects.length}<div class="card"><Empty title="No projects found" hint={canCreate ? 'Create a project to start recording materials and payments.' : 'Ask your administrator to assign you to a project.'} /></div>{:else}
	<ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
		{#each data.projects as p (p.id)}
			{@const t = byId.get(p.id)}
			<li><a href="/projects/{p.id}" class="card grid h-full content-start gap-3 p-4 hover:border-accent active:bg-muted">
				<div class="flex items-start justify-between gap-2"><h2 class="min-w-0 font-semibold">{p.name}</h2>
					<span class="badge {p.status === 'active' ? 'badge-success' : p.status === 'on_hold' ? 'badge-warning' : p.status === 'completed' ? 'badge-primary' : ''}">{PROJECT_STATUS[p.status]}</span></div>
				<p class="text-sm text-subtle">{p.customer_name}{p.location ? ` · ${p.location}` : ''}<br />Started {formatDate(p.start_date)}</p>
				<dl class="grid grid-cols-2 gap-2 border-t pt-3 text-sm">
					{#if t?.received != null}<div><dt class="text-xs text-subtle">Received</dt><dd class="money font-semibold text-success">{formatMoney(t.received)}</dd></div>{/if}
					{#if t?.cash != null}<div><dt class="text-xs text-subtle">Cash position</dt><dd class="money font-semibold {isNegative(t.cash) ? 'text-expense' : ''}">{formatMoney(t.cash)}</dd></div>{/if}
				</dl>
			</a></li>
		{/each}
	</ul>
{/if}
<Modal bind:open={adding} title="New project"><ProjectForm action="?/create" ondone={() => (adding = false)} /></Modal>
