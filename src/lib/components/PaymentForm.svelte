<script lang="ts">
	import ActionForm from './ActionForm.svelte';
	import Field from './Field.svelte';
	import ProjectField from './ProjectField.svelte';
	import { PAYMENT_METHOD, todayISO } from '#lib/utils/format.ts';
	import type { Option, Txn } from '#lib/types.ts';

	let { projectId, projects = [], existing, ondone }: { projectId?: string; projects?: Option[]; existing?: Txn; ondone: () => void } = $props();
	const requestId = crypto.randomUUID();
</script>

<ActionForm action="?/addPayment" onsuccess={ondone} class="grid grid-cols-2 gap-3">
	{#snippet children({ pending, errors })}
		<input type="hidden" name="client_request_id" value={requestId} />
		{#if existing}<input type="hidden" name="id" value={existing.id} />{/if}
		<ProjectField projectId={existing?.project_id ?? projectId} {projects} error={errors.project_id} />
		<Field label="Amount received (₹)" required class="col-span-2" error={errors.amount}><input class="input text-xl font-semibold" name="amount" value={existing?.amount ?? ''} inputmode="decimal" autocomplete="off" /></Field>
		<Field label="Payment date" required error={errors.payment_date}><input class="input" type="date" name="payment_date" value={existing?.txn_date ?? todayISO()} /></Field>
		<Field label="Method" required error={errors.method}>
			<select class="input" name="method" value={existing?.method ?? 'upi'}>{#each Object.entries(PAYMENT_METHOD) as [k, v]}<option value={k}>{v}</option>{/each}</select>
		</Field>
		<Field label="Reference number" class="col-span-2" error={errors.reference_number}><input class="input" name="reference_number" value={existing?.reference_number ?? ''} autocomplete="off" /></Field>
		<Field label="Description" class="col-span-2" error={errors.description}><input class="input" name="description" value={existing?.description ?? ''} /></Field>
		<Field label="Notes" class="col-span-2" error={errors.notes}><textarea class="input" name="notes" value={existing?.notes ?? ''}></textarea></Field>
		<button class="btn btn-primary col-span-2 h-12" disabled={pending}>{pending ? 'Saving…' : existing ? 'Save changes' : 'Record payment'}</button>
	{/snippet}
</ActionForm>
