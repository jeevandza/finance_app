<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import Field from '#lib/components/Field.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let adding = $state(false);
	let result = $state<FormState | null>(null);
	let search = $state('');
	const shown = $derived(data.vendors.filter((v) => `${v.business_name} ${v.admin_name} ${v.admin_email}`.toLowerCase().includes(search.toLowerCase())));
</script>

<PageHeader title="Vendors" subtitle="{data.vendors.length} companies"><button class="btn btn-primary" onclick={() => (adding = true)}>Add vendor</button></PageHeader>
<ShareLink {result} />
<input class="input md:max-w-sm" type="search" bind:value={search} placeholder="Search company or administrator" aria-label="Search vendors" />
{#if !shown.length}<div class="card"><Empty title="No vendors found" /></div>{:else}
	<ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
		{#each shown as v (v.id)}
			<li class="card grid gap-3 p-4">
				<div class="flex items-start justify-between gap-2">
					<a href="/vendors/{v.id}" class="min-w-0 font-semibold hover:underline">{v.business_name}</a>
					<span class="badge {v.status === 'active' ? 'badge-success' : 'badge-danger'}">{v.status === 'active' ? 'Active' : 'Inactive'}</span>
				</div>
				<div class="text-sm text-subtle"><p class="truncate">{v.admin_name} · {v.admin_email}</p><p>{v.users} users · {v.projects} projects{v.admin_pending ? ' · invite pending' : ''}</p></div>
				<div class="grid grid-cols-2 gap-2">
					<a class="btn btn-outline" href="/vendors/{v.id}">Manage</a>
					<form method="POST" action="?/open"><input type="hidden" name="id" value={v.id} /><button class="btn btn-outline w-full">View data</button></form>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<Modal bind:open={adding} title="Add vendor">
	<ActionForm action="?/create" class="grid gap-3" onsuccess={(r) => { result = r; adding = false; }}>
		{#snippet children({ pending, errors, values })}
			<Field label="Company name" required error={errors.business_name}><input class="input" name="business_name" value={values?.business_name ?? ''} /></Field>
			<Field label="Company contact number" error={errors.contact_number}><input class="input" name="contact_number" inputmode="tel" value={values?.contact_number ?? ''} /></Field>
			<Field label="Address" error={errors.address}><textarea class="input" name="address" value={values?.address ?? ''}></textarea></Field>
			<h3 class="mt-2 text-sm font-semibold">Vendor Admin (company's primary login)</h3>
			<Field label="Name" required error={errors.admin_name}><input class="input" name="admin_name" value={values?.admin_name ?? ''} /></Field>
			<Field label="Email" required error={errors.admin_email}><input class="input" type="email" name="admin_email" value={values?.admin_email ?? ''} /></Field>
			<button class="btn btn-primary h-12" disabled={pending}>{pending ? 'Creating…' : 'Create vendor'}</button>
		{/snippet}
	</ActionForm>
</Modal>
