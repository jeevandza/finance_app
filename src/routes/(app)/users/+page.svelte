<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let adding = $state(false);
	let result = $state<FormState | null>(null);
</script>

<PageHeader title="Users" subtitle="{data.users.length} people">{#if data.ctx.perms.includes('users.create')}<button class="btn btn-primary" onclick={() => (adding = true)}>Invite user</button>{/if}</PageHeader>
<ShareLink {result} />
<div class="card"><ul class="divide-y">
	{#each data.users as u (u.id)}
		<li><a href="/users/{u.id}" class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted md:px-5">
			<span class="min-w-0"><span class="block font-medium">{u.full_name}</span><span class="block truncate text-sm text-subtle">{u.email}</span>
				<span class="mt-1 flex flex-wrap gap-1"><span class="badge badge-primary">{u.role_name}</span>{#if u.account_status === 'inactive'}<span class="badge badge-danger">Inactive</span>{/if}{#if u.pending}<span class="badge badge-warning">Invite pending</span>{/if}</span></span>
			<span class="shrink-0 text-sm text-subtle">{u.is_vendor_admin ? 'All projects' : `${u.projects} projects`}</span>
		</a></li>
	{/each}
</ul></div>
<Modal bind:open={adding} title="Invite user">
	<ActionForm action="?/create" class="grid gap-3" onsuccess={(r) => { result = r; adding = false; }}>
		{#snippet children({ pending, errors, values })}
			<Field label="Full name" required error={errors.full_name}><input class="input" name="full_name" value={values?.full_name ?? ''} /></Field>
			<Field label="Email" required error={errors.email}><input class="input" type="email" name="email" value={values?.email ?? ''} /></Field>
			<Field label="Role" required error={errors.role_id}><select class="input" name="role_id" value={values?.role_id ?? ''}><option value="">Choose a role</option>{#each data.roles as r (r.id)}<option value={r.id}>{r.name}</option>{/each}</select></Field>
			<button class="btn btn-primary h-12" disabled={pending}>Send invitation</button>
		{/snippet}
	</ActionForm>
</Modal>
