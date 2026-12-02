<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import ActionForm from './ActionForm.svelte';
	import Empty from './Empty.svelte';
	import Field from './Field.svelte';
	import MaterialForm from './MaterialForm.svelte';
	import Modal from './Modal.svelte';
	import PaymentForm from './PaymentForm.svelte';
	import { formatDate, formatDateTime, PAYMENT_METHOD } from '#lib/utils/format.ts';
	import { formatMoney, formatQty } from '#lib/utils/money.ts';
	import type { Kind, Option, Txn } from '#lib/types.ts';

	let { rows, projectId, projects = [], only, showProject = false, addable = true, closed = false }: {
		rows: Txn[]; projectId?: string; projects?: (Option & { status?: string })[]; only?: Kind; showProject?: boolean; addable?: boolean; closed?: boolean;
	} = $props();

	const ctx = $derived(page.data.ctx!);
	const has = (p: string) => ctx.perms.includes(p);
	const seesPrices = $derived(ctx.restrictions.includes('materials.view_cost') && ctx.restrictions.includes('materials.view_selling_price'));
	const canMaterial = $derived(addable && !closed && only !== 'payment' && has('materials.create'));
	const canPayment = $derived(addable && !closed && only !== 'material' && has('payments.create'));

	let adding = $state<Kind | 'choose' | null>(null);
	let selectedId = $state<string | null>(null);
	let mode = $state<'view' | 'edit' | 'reverse'>('view');
	const row = $derived(rows.find((r) => r.id === selectedId));
	const open = (id: string) => { mode = 'view'; selectedId = id; };

	const details = (r: Txn): [string, string | null | undefined][] => [
		['Project', r.project_name],
		...(r.kind === 'material' ? [
			['Material', r.material_name], ['Quantity', `${formatQty(r.quantity ?? '')} ${r.unit}`],
			['Purchase price / unit', r.purchase_price != null ? formatMoney(r.purchase_price) : null],
			['Selling price / unit', r.selling_price != null ? formatMoney(r.selling_price) : null],
			['Total actual cost', r.amount != null ? formatMoney(r.amount) : null],
			['Total selling value', r.selling_amount != null ? formatMoney(r.selling_amount) : null],
			['Expected profit', r.profit != null ? formatMoney(r.profit) : null], ['Supplier', r.supplier_name]
		] : [
			['Amount received', formatMoney(r.amount)], ['Method', r.method && PAYMENT_METHOD[r.method]], ['Reference', r.reference_number]
		]) as [string, string | null | undefined][],
		['Date', formatDate(r.txn_date)], ['Description', r.description], ['Notes', r.notes],
		['Recorded by', r.recorded_by], ['Recorded at', formatDateTime(r.created_at)]
	];
</script>

{#snippet amount(r: Txn)}
	<span class={r.amount === null ? 'font-normal text-subtle' : r.kind === 'payment' ? 'text-success' : 'text-expense'}>{r.amount === null ? 'Hidden' : `${r.kind === 'payment' ? '+' : '−'}${formatMoney(r.amount)}`}</span>
{/snippet}
{#snippet reversed(r: Txn)}{#if r.status === 'reversed'}<span class="badge badge-danger">Reversed</span>{/if}{/snippet}

{#if canMaterial || canPayment}
	<div class="hidden justify-end gap-2 md:flex">
		{#if canMaterial}<button class="btn btn-outline" onclick={() => (adding = 'material')}>Add material</button>{/if}
		{#if canPayment}<button class="btn btn-primary" onclick={() => (adding = 'payment')}>Record payment</button>{/if}
	</div>
	<button aria-label="Add transaction" onclick={() => (adding = canMaterial && canPayment ? 'choose' : canMaterial ? 'material' : 'payment')}
		class="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 grid size-14 place-items-center rounded-2xl bg-primary text-on-primary shadow-lg active:scale-95 md:hidden">
		<Plus class="size-6" />
	</button>
{/if}

<div class="card">
	{#if !rows.length}<Empty title="No transactions found" />{:else}
		<ul class="divide-y lg:hidden">
			{#each rows as r (r.id)}
				<li class:opacity-60={r.status === 'reversed'}>
					<button class="flex w-full items-start justify-between gap-3 px-4 py-3 text-left active:bg-muted" onclick={() => open(r.id)}>
						<span class="min-w-0">
							<span class="block truncate font-medium">{r.title}</span>
							<span class="block text-xs text-subtle">{showProject ? `${r.project_name} · ` : ''}{formatDate(r.txn_date)}{r.kind === 'material' ? ` · ${formatQty(r.quantity ?? '')} ${r.unit}` : ''}</span>
							{@render reversed(r)}
						</span>
						<span class="money shrink-0 text-right font-semibold">{@render amount(r)}
							{#if r.selling_amount}<span class="block text-xs font-normal text-subtle">Sell {formatMoney(r.selling_amount)}</span>{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
		<div class="hidden overflow-x-auto lg:block">
			<table class="w-full text-sm">
				<thead><tr class="border-b">
					<th class="th">Transaction</th>{#if showProject}<th class="th">Project</th>{/if}<th class="th">Date</th><th class="th">Recorded by</th>
					<th class="th text-right">Selling value</th><th class="th text-right">Amount</th>
				</tr></thead>
				<tbody>
					{#each rows as r (r.id)}
						<tr class="cursor-pointer border-b last:border-0 hover:bg-muted/60" class:opacity-60={r.status === 'reversed'} onclick={() => open(r.id)}>
							<td class="td"><button class="text-left font-medium" onclick={(e) => { e.stopPropagation(); open(r.id); }}>{r.title}</button> {@render reversed(r)}
								{#if r.kind === 'material'}<span class="block text-xs text-subtle">{formatQty(r.quantity ?? '')} {r.unit}{r.detail ? ` · ${r.detail}` : ''}</span>{/if}</td>
							{#if showProject}<td class="td">{r.project_name}</td>{/if}
							<td class="td whitespace-nowrap">{formatDate(r.txn_date)}</td><td class="td">{r.recorded_by}</td>
							<td class="td money text-right">{r.selling_amount ? formatMoney(r.selling_amount) : '—'}</td>
							<td class="td money text-right font-semibold">{@render amount(r)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<Modal bind:open={() => adding !== null, (v) => { if (!v) adding = null; }}
	title={adding === 'material' ? 'Add material' : adding === 'payment' ? 'Record customer payment' : 'Add transaction'}>
	{#if adding === 'choose'}
		<div class="grid gap-2">
			<button class="btn btn-outline h-16 justify-start text-base" onclick={() => (adding = 'material')}>Material purchase</button>
			<button class="btn btn-outline h-16 justify-start text-base" onclick={() => (adding = 'payment')}>Customer payment</button>
		</div>
	{:else if adding === 'material'}<MaterialForm {projectId} {projects} ondone={() => (adding = null)} />
	{:else if adding === 'payment'}<PaymentForm {projectId} {projects} ondone={() => (adding = null)} />{/if}
</Modal>

<Modal bind:open={() => !!row, (v) => { if (!v) selectedId = null; }} title={row?.kind === 'payment' ? 'Customer payment' : 'Material'}>
	{#if row}
		{#if mode === 'edit' && row.kind === 'material'}<MaterialForm existing={row} ondone={() => (mode = 'view')} />
		{:else if mode === 'edit'}<PaymentForm existing={row} ondone={() => (mode = 'view')} />
		{:else}
			<div class="grid gap-4">
				{#if row.status === 'reversed'}<p class="rounded-lg bg-expense/10 p-3 text-sm">Reversed: {row.reversal_reason}. Excluded from all totals.</p>{/if}
				<dl class="grid divide-y text-sm">
					{#each details(row).filter(([, v]) => v) as [k, v]}
						<div class="flex justify-between gap-4 py-2"><dt class="text-subtle">{k}</dt><dd class="money min-w-0 break-words text-right font-medium whitespace-pre-wrap">{v}</dd></div>
					{/each}
				</dl>
				{#if row.status === 'posted' && mode === 'view'}
					<div class="flex gap-2">
						{#if has(`${row.kind}s.edit`) && (row.kind === 'payment' || seesPrices)}<button class="btn btn-outline flex-1" onclick={() => (mode = 'edit')}>Edit</button>{/if}
						{#if has('transactions.edit')}<button class="btn btn-danger flex-1" onclick={() => (mode = 'reverse')}>Reverse</button>{/if}
					</div>
				{/if}
				{#if mode === 'reverse' && row.status === 'posted'}
					<ActionForm action="?/reverse" onsuccess={() => (mode = 'view')} class="grid gap-3 rounded-lg border p-3">
						{#snippet children({ pending })}
							<input type="hidden" name="id" value={row.id} /><input type="hidden" name="kind" value={row.kind} />
							<Field label="Reason for reversal" required hint="Reversal is permanent. Add a new entry if something replaces it."><textarea class="input" name="reason" maxlength="500" required></textarea></Field>
							<div class="grid grid-cols-2 gap-2"><button type="button" class="btn btn-outline" onclick={() => (mode = 'view')}>Cancel</button><button class="btn btn-danger" disabled={pending}>Confirm reversal</button></div>
						{/snippet}
					</ActionForm>
				{/if}
			</div>
		{/if}
	{/if}
</Modal>
