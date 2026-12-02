<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Empty from '#lib/components/Empty.svelte';
	let { data } = $props();
</script>

<p class="text-sm text-subtle">The Vendor Admin can always see every project. Others see only projects they are assigned to.</p>
{#if data.candidates.length}
	<ActionForm action="?/add" reset class="grid gap-2 sm:grid-cols-[minmax(0,20rem)_auto] sm:justify-start">
		{#snippet children({ pending })}
			<select class="input" name="user_id" aria-label="Person to add"><option value="">Choose a person</option>{#each data.candidates as c (c.id)}<option value={c.id}>{c.full_name}</option>{/each}</select>
			<button class="btn btn-primary h-12 md:h-9" disabled={pending}>Assign to project</button>
		{/snippet}
	</ActionForm>
{/if}
<div class="card">
	{#if !data.members.length}<Empty title="Nobody is assigned yet" />{:else}
		<ul class="divide-y">{#each data.members as m (m.id)}
			<li class="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
				<div class="min-w-0"><p class="font-medium">{m.full_name}</p><p class="truncate text-sm text-subtle">{m.email}</p></div>
				<ActionForm action="?/remove" confirm="Remove {m.full_name} from this project?">{#snippet children({ pending })}<input type="hidden" name="user_id" value={m.id} /><button class="btn btn-danger" disabled={pending}>Remove</button>{/snippet}</ActionForm>
			</li>
		{/each}</ul>
	{/if}
</div>
