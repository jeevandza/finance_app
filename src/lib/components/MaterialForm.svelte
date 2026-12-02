<script lang="ts">
	import { untrack } from 'svelte';
	import ActionForm from './ActionForm.svelte';
	import Field from './Field.svelte';
	import ProjectField from './ProjectField.svelte';
	import { todayISO, UNITS } from '#lib/utils/format.ts';
	import { formatMoney, formatQty, previewTotals } from '#lib/utils/money.ts';
	import type { Option, Txn } from '#lib/types.ts';

	let { projectId, projects = [], existing, ondone }: { projectId?: string; projects?: Option[]; existing?: Txn; ondone: () => void } = $props();
	// One id per opened form: double taps and retries cannot create a second row.
	const requestId = crypto.randomUUID();
	const initial = untrack(() => existing);
	let quantity = $state(initial?.quantity ? formatQty(initial.quantity) : '');
	let purchase = $state(initial?.purchase_price ?? '');
	let selling = $state(initial?.selling_price ?? '');
	const preview = $derived(previewTotals(quantity.trim(), purchase.trim(), selling.trim()));
</script>

<ActionForm action="?/addMaterial" onsuccess={ondone} class="grid grid-cols-2 gap-3">
	{#snippet children({ pending, errors })}
		<input type="hidden" name="client_request_id" value={requestId} />
		{#if existing}<input type="hidden" name="id" value={existing.id} />{/if}
		<ProjectField projectId={existing?.project_id ?? projectId} {projects} error={errors.project_id} />
		<Field label="Material name" required class="col-span-2" error={errors.material_name}><input class="input" name="material_name" value={existing?.material_name ?? ''} autocomplete="off" /></Field>
		<Field label="Quantity" required error={errors.quantity}><input class="input" name="quantity" bind:value={quantity} inputmode="decimal" autocomplete="off" /></Field>
		<Field label="Unit" required error={errors.unit}><input class="input" name="unit" list="units" value={existing?.unit ?? 'pieces'} autocomplete="off" /></Field>
		<datalist id="units">{#each UNITS as u}<option value={u}></option>{/each}</datalist>
		<Field label="Purchase price / unit (₹)" required error={errors.purchase_price}><input class="input" name="purchase_price" bind:value={purchase} inputmode="decimal" autocomplete="off" /></Field>
		<Field label="Selling price / unit (₹)" required error={errors.selling_price}><input class="input" name="selling_price" bind:value={selling} inputmode="decimal" autocomplete="off" /></Field>
		<dl aria-live="polite" class="col-span-2 grid grid-cols-3 gap-2 rounded-lg bg-muted p-3 text-center">
			<div><dt class="text-xs text-subtle">Actual cost</dt><dd class="money break-all text-sm font-semibold text-expense">{formatMoney(preview?.cost)}</dd></div>
			<div><dt class="text-xs text-subtle">Selling value</dt><dd class="money break-all text-sm font-semibold text-primary">{formatMoney(preview?.selling)}</dd></div>
			<div><dt class="text-xs text-subtle">Expected profit</dt><dd class="money break-all text-sm font-semibold text-success">{formatMoney(preview?.profit)}</dd></div>
		</dl>
		<Field label="Transaction date" required error={errors.transaction_date}><input class="input" type="date" name="transaction_date" value={existing?.txn_date ?? todayISO()} /></Field>
		<Field label="Supplier" error={errors.supplier_name}><input class="input" name="supplier_name" value={existing?.supplier_name ?? ''} /></Field>
		<Field label="Description" class="col-span-2" error={errors.description}><input class="input" name="description" value={existing?.description ?? ''} /></Field>
		<Field label="Notes" class="col-span-2" error={errors.notes}><textarea class="input" name="notes" value={existing?.notes ?? ''}></textarea></Field>
		<button class="btn btn-primary col-span-2 h-12" disabled={pending}>{pending ? 'Saving…' : existing ? 'Save changes' : 'Add material'}</button>
	{/snippet}
</ActionForm>
