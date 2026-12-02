<script lang="ts">
	import { formatMoney, isNegative } from '#lib/utils/money.ts';
	import type { Totals } from '#lib/types.ts';
	let { totals: t, filtered = false }: { totals: Totals; filtered?: boolean } = $props();
</script>

{#snippet card(label: string, value: string, tone: string, hint = '', cls = '')}
	<div class="card p-3.5 md:p-4 {cls}">
		<p class="text-xs font-medium text-subtle">{label}</p>
		<p class="money mt-1.5 break-all text-lg font-semibold tracking-tight md:text-2xl {tone}">{value}</p>
		{#if hint}<p class="mt-1 text-xs text-subtle">{hint}</p>{/if}
	</div>
{/snippet}

<!-- Actual cash (solid) is kept apart from expected sales figures (dashed). Hidden figures are omitted. -->
<div class="grid gap-4">
	{#if t.received !== null || t.cost !== null}
		<section>
			<h2 class="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">Actual money</h2>
			<div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
				{#if t.received !== null}{@render card('Received from customers', formatMoney(t.received), 'text-success')}{/if}
				{#if t.cost !== null}{@render card('Material cost', formatMoney(t.cost), 'text-expense')}{/if}
				{#if t.cash !== null}
					{@render card(filtered ? 'Net cash movement in period' : 'Cash position', formatMoney(t.cash), isNegative(t.cash) ? 'text-expense' : 'text-success', 'Received − material cost', 'col-span-2 lg:col-span-1')}
				{/if}
			</div>
		</section>
	{/if}
	<section>
		{#if t.selling !== null || t.profit !== null}<h2 class="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">Expected from material sales (not yet cash)</h2>{/if}
		<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
			{#if t.selling !== null}{@render card('Selling value', formatMoney(t.selling), 'text-primary', '', 'border-dashed')}{/if}
			{#if t.profit !== null}{@render card('Expected profit', formatMoney(t.profit), 'text-primary', 'Selling value − cost', 'border-dashed')}{/if}
			{#if t.material_count !== null}{@render card('Material entries', String(t.material_count), '')}{/if}
			{#if t.payment_count !== null}{@render card('Customer payments', String(t.payment_count), '')}{/if}
		</div>
	</section>
</div>
