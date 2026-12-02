<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let result = $state<FormState | null>(null);
	// Re-seeded whenever fresh data arrives (but not while the user is ticking).
	let selected = $derived(data.permissions.filter((p) => p.granted).map((p) => String(p.id)));
	let extras = $derived(data.restrictions.filter((p) => p.granted).map((p) => String(p.id)));
	const modules = $derived([...Map.groupBy(data.permissions, (p) => p.module)]);
	const editable = $derived(data.role.editable);
	function toggle(list: typeof data.permissions, on: boolean) {
		const ids = list.filter((p) => p.mine).map((p) => String(p.id));
		selected = on ? [...new Set([...selected, ...ids])] : selected.filter((i) => !ids.includes(i));
	}
	const all = (list: typeof data.permissions) => list.filter((p) => p.mine).every((p) => selected.includes(String(p.id)));
</script>

<PageHeader title={data.role.role_name} subtitle={data.role.is_system_role ? 'Protected role with full access' : (data.role.description ?? 'Custom role')} />
<ShareLink {result} />
{#if !editable && !data.role.is_system_role}<p class="text-sm text-subtle">Read-only: you cannot change your own role or one with more access than yours.</p>{/if}
<ActionForm action="?/permissions" class="grid gap-4" onsuccess={(r) => (result = r)}>
	{#snippet children({ pending })}
		{#if editable}<label class="flex min-h-11 items-center gap-2 text-sm font-medium"><input type="checkbox" class="size-5 accent-(--primary)" checked={all(data.permissions)} onchange={(e) => toggle(data.permissions, e.currentTarget.checked)} /> Select all permissions</label>{/if}
		<div class="card divide-y">
			{#each modules as [name, list] (name)}
				<fieldset class="grid gap-1 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center md:px-5" disabled={!editable}>
					<legend class="sr-only">{name}</legend>
					<label class="flex items-center gap-2"><input type="checkbox" class="size-5 accent-(--primary)" aria-label="Select all for {name}" checked={all(list)} onchange={(e) => toggle(list, e.currentTarget.checked)} />
						<span><span class="block text-sm font-semibold">{name}</span><span class="block text-xs text-subtle">{list[0].hint}</span></span></label>
					<div class="grid grid-cols-4 md:w-80">
						{#each list as p (p.id)}
							<label class="flex min-h-11 flex-col items-center justify-center gap-1 text-xs capitalize"><input type="checkbox" class="size-5 accent-(--primary)" name="permission" value={String(p.id)} bind:group={selected} disabled={!p.mine} />{p.action}</label>
						{/each}
					</div>
				</fieldset>
			{/each}
		</div>
		<fieldset class="card grid gap-2 p-4 md:px-5" disabled={!editable}>
			<legend class="sr-only">Financial visibility</legend>
			<p class="text-sm font-semibold">Financial visibility</p>
			{#each data.restrictions as r (r.id)}<label class="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" class="size-5 accent-(--primary)" name="restriction" value={String(r.id)} bind:group={extras} disabled={!r.mine} />{r.label}</label>{/each}
		</fieldset>
		{#if editable}<button class="btn btn-primary h-12 md:justify-self-start" disabled={pending}>{pending ? 'Saving…' : 'Save permissions'}</button>{/if}
	{/snippet}
</ActionForm>
{#if editable}
	<section class="card p-4 md:p-5">
		<ActionForm action="?/rename" class="grid gap-3 md:grid-cols-2" onsuccess={(r) => (result = r)}>
			{#snippet children({ pending, errors })}
				<Field label="Role name" error={errors.role_name}><input class="input" name="role_name" value={data.role.role_name} /></Field>
				<Field label="Description" error={errors.description}><input class="input" name="description" value={data.role.description ?? ''} /></Field>
				<button class="btn btn-outline md:justify-self-start" disabled={pending}>Rename</button>
			{/snippet}
		</ActionForm>
	</section>
{/if}
{#if data.role.deletable}<ActionForm action="?/remove" confirm="Delete this role?" class="grid gap-2">{#snippet children({ pending })}<button class="btn btn-danger md:justify-self-start" disabled={pending}>Delete role</button>{/snippet}</ActionForm>{/if}
