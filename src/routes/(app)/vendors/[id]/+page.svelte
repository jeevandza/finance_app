<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let result = $state<FormState | null>(null);
	const v = $derived(data.vendor);
</script>

<PageHeader title={v.business_name} subtitle={v.status === 'active' ? 'Active vendor' : 'Inactive vendor'}>
	<form method="POST" action="/vendors?/open"><input type="hidden" name="id" value={v.id} /><button class="btn btn-primary">View data</button></form>
</PageHeader>
<ShareLink {result} />
<section class="card p-4 md:p-5">
	<ActionForm action="?/save" class="grid gap-3 md:grid-cols-2" onsuccess={(r) => (result = r)}>
		{#snippet children({ pending, errors })}
			<Field label="Company name" required error={errors.business_name}><input class="input" name="business_name" value={v.business_name} /></Field>
			<Field label="Contact number" error={errors.contact_number}><input class="input" name="contact_number" value={v.contact_number ?? ''} /></Field>
			<Field label="Address" class="md:col-span-2" error={errors.address}><textarea class="input" name="address" value={v.address ?? ''}></textarea></Field>
			<button class="btn btn-primary md:justify-self-start" disabled={pending}>Save company</button>
		{/snippet}
	</ActionForm>
	<ActionForm action="?/status" class="mt-3 grid" onsuccess={(r) => (result = r)} confirm={v.status === 'active' ? `Deactivate ${v.business_name}? All its users are signed out.` : undefined}>
		{#snippet children({ pending })}
			<input type="hidden" name="status" value={v.status === 'active' ? 'inactive' : 'active'} />
			<button class="btn {v.status === 'active' ? 'btn-danger' : 'btn-outline'} md:justify-self-start" disabled={pending}>{v.status === 'active' ? 'Deactivate vendor' : 'Activate vendor'}</button>
		{/snippet}
	</ActionForm>
</section>
<section class="card">
	<h2 class="card-title pb-2">Users</h2>
	<ul class="divide-y">
		{#each data.users as u (u.id)}
			<li class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 md:px-5">
				<div class="min-w-0"><p class="font-medium">{u.full_name} {#if u.account_status === 'inactive'}<span class="badge badge-danger">Inactive</span>{/if}{#if u.pending}<span class="badge badge-warning">Invite pending</span>{/if}</p>
					<p class="truncate text-sm text-subtle">{u.email} · {u.role_name}</p></div>
				<div class="flex gap-2">
					{#if u.pending}<ActionForm action="?/invite" onsuccess={(r) => (result = r)}>{#snippet children({ pending })}<input type="hidden" name="id" value={u.id} /><button class="btn btn-outline" disabled={pending}>New invite link</button>{/snippet}</ActionForm>{/if}
					{#if !u.is_vendor_admin}<ActionForm action="?/toggle" onsuccess={(r) => (result = r)}>{#snippet children({ pending })}<input type="hidden" name="id" value={u.id} /><input type="hidden" name="status" value={u.account_status === 'active' ? 'inactive' : 'active'} /><button class="btn btn-outline" disabled={pending}>{u.account_status === 'active' ? 'Deactivate' : 'Activate'}</button>{/snippet}</ActionForm>{/if}
				</div>
			</li>
		{/each}
	</ul>
</section>
