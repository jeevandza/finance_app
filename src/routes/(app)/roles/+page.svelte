<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	let { data } = $props();
	let adding = $state(false);
</script>

<PageHeader title="Roles" subtitle="What each person in your company can do">{#if data.ctx.perms.includes('roles.create') && !data.ctx.user.isSuper}<button class="btn btn-primary" onclick={() => (adding = true)}>New role</button>{/if}</PageHeader>
<ul class="grid gap-3 md:grid-cols-2">
	{#each data.roles as r (r.id)}
		<li><a class="card flex items-center justify-between gap-3 p-4 hover:border-accent" href="/roles/{r.id}">
			<span><span class="font-semibold">{r.role_name}</span>{#if r.is_system_role} <span class="badge">Protected</span>{/if}<span class="block text-sm text-subtle">{r.description}</span></span>
			<span class="shrink-0 text-sm text-subtle">{r.users} users</span>
		</a></li>
	{/each}
</ul>
<Modal bind:open={adding} title="New role">
	<ActionForm action="?/create" class="grid gap-3">
		{#snippet children({ pending, errors })}
			<Field label="Role name" required error={errors.role_name}><input class="input" name="role_name" placeholder="Accountant, Site Supervisor…" /></Field>
			<Field label="Description" error={errors.description}><input class="input" name="description" /></Field>
			<button class="btn btn-primary h-12" disabled={pending}>Create and set permissions</button>
		{/snippet}
	</ActionForm>
</Modal>
