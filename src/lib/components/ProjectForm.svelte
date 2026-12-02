<script lang="ts">
	import ActionForm from './ActionForm.svelte';
	import Field from './Field.svelte';
	import { PROJECT_STATUS, todayISO } from '#lib/utils/format.ts';
	import type { Project } from '#lib/types.ts';
	let { action, existing, ondone }: { action: string; existing?: Project; ondone: () => void } = $props();
</script>

<ActionForm {action} onsuccess={ondone} class="grid grid-cols-2 gap-3">
	{#snippet children({ pending, errors })}
		<Field label="Project name" required class="col-span-2" error={errors.name}><input class="input" name="name" value={existing?.name ?? ''} /></Field>
		<Field label="Customer name" required class="col-span-2 sm:col-span-1" error={errors.customer_name}><input class="input" name="customer_name" value={existing?.customer_name ?? ''} /></Field>
		<Field label="Customer contact" class="col-span-2 sm:col-span-1" error={errors.customer_contact}><input class="input" name="customer_contact" value={existing?.customer_contact ?? ''} inputmode="tel" /></Field>
		<Field label="Location" class="col-span-2" error={errors.location}><input class="input" name="location" value={existing?.location ?? ''} /></Field>
		<Field label="Start date" required error={errors.start_date}><input class="input" type="date" name="start_date" value={existing?.start_date ?? todayISO()} /></Field>
		<Field label="Expected completion" error={errors.expected_completion_date}><input class="input" type="date" name="expected_completion_date" value={existing?.expected_completion_date ?? ''} /></Field>
		<Field label="Status" required class="col-span-2">
			<select class="input" name="status" value={existing?.status ?? 'active'}>{#each Object.entries(PROJECT_STATUS) as [k, v]}<option value={k}>{v}</option>{/each}</select>
		</Field>
		<Field label="Description" class="col-span-2" error={errors.description}><textarea class="input" name="description" value={existing?.description ?? ''}></textarea></Field>
		<button class="btn btn-primary col-span-2 h-12" disabled={pending}>{pending ? 'Saving…' : existing ? 'Save changes' : 'Create project'}</button>
	{/snippet}
</ActionForm>
