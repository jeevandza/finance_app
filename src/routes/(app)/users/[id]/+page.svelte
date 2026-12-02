<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let result = $state<FormState | null>(null);
	const u = $derived(data.person);
	const has = (k: string) => data.ctx.perms.includes(k);
	const own = $derived(u.id === data.ctx.user.id);
</script>

<PageHeader title={u.full_name} subtitle={u.email} />
<ShareLink {result} />
<section class="card grid gap-3 p-4 md:p-5">
	<p class="flex flex-wrap gap-1"><span class="badge badge-primary">{u.role_name}</span><span class="badge {u.account_status === 'active' ? 'badge-success' : 'badge-danger'}">{u.account_status === 'active' ? 'Active' : 'Inactive'}</span>{#if u.pending}<span class="badge badge-warning">Invite pending</span>{/if}</p>
	{#if u.is_vendor_admin}<p class="text-sm text-subtle">Primary Vendor Admin: cannot be deactivated, removed or given another role.</p>{/if}
	{#if has('users.edit')}
		<ActionForm action="?/save" class="grid gap-3 md:grid-cols-2" onsuccess={(r) => (result = r)}>
			{#snippet children({ pending })}
				<Field label="Full name" required><input class="input" name="full_name" value={u.full_name} /></Field>
				{#if !u.is_vendor_admin && !own}<Field label="Role"><select class="input" name="role_id" value={u.role_id}>{#each data.roles as r (r.id)}<option value={r.id}>{r.name}</option>{/each}</select></Field>{/if}
				<button class="btn btn-primary md:justify-self-start" disabled={pending}>Save</button>
			{/snippet}
		</ActionForm>
	{/if}
	<div class="flex flex-wrap gap-2">
		{#if u.pending && (has('users.create') || has('users.edit'))}<ActionForm action="?/invite" onsuccess={(r) => (result = r)}>{#snippet children({ pending })}<button class="btn btn-outline" disabled={pending}>New invite link</button>{/snippet}</ActionForm>{/if}
		{#if !u.is_vendor_admin && !own && has('users.edit')}<ActionForm action="?/toggle" onsuccess={(r) => (result = r)}>{#snippet children({ pending })}<input type="hidden" name="status" value={u.account_status === 'active' ? 'inactive' : 'active'} /><button class="btn btn-outline" disabled={pending}>{u.account_status === 'active' ? 'Deactivate' : 'Activate'}</button>{/snippet}</ActionForm>{/if}
		{#if !u.is_vendor_admin && !own && has('users.delete')}<ActionForm action="?/remove" confirm="Remove {u.full_name}? Their past entries are kept.">{#snippet children({ pending })}<button class="btn btn-danger" disabled={pending}>Remove user</button>{/snippet}</ActionForm>{/if}
	</div>
</section>
{#if !u.is_vendor_admin}
	<section class="card">
		<h2 class="card-title pb-2">Assigned projects</h2>
		{#if data.available.length}
			<ActionForm action="?/assign" reset class="grid gap-2 px-4 pb-3 sm:grid-cols-[minmax(0,20rem)_auto] sm:justify-start md:px-5">
				{#snippet children({ pending })}<select class="input" name="project_id" aria-label="Project"><option value="">Choose a project</option>{#each data.available as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select><button class="btn btn-outline h-12 md:h-9" disabled={pending}>Assign</button>{/snippet}
			</ActionForm>
		{/if}
		<ul class="divide-y border-t">{#each data.assigned as p (p.id)}
			<li class="flex items-center justify-between gap-3 px-4 py-2 md:px-5"><a class="font-medium hover:underline" href="/projects/{p.id}">{p.name}</a>
				{#if has('projects.edit') && !data.ctx.user.isSuper}<ActionForm action="?/unassign">{#snippet children({ pending })}<input type="hidden" name="project_id" value={p.id} /><button class="btn btn-ghost text-expense" disabled={pending}>Remove</button>{/snippet}</ActionForm>{/if}</li>
		{:else}<li class="px-4 py-4 text-sm text-subtle md:px-5">No projects assigned.</li>{/each}</ul>
	</section>
{/if}
