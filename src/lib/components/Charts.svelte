<script lang="ts">
	import Empty from './Empty.svelte';
	import { formatMonth } from '#lib/utils/format.ts';
	import { chartNumber, formatMoney, shortMoney } from '#lib/utils/money.ts';
	import type { ProjectTotals, Trend } from '#lib/types.ts';

	let { trend, projects }: { trend?: Trend[]; projects?: ProjectTotals[] } = $props();
	const SERIES = [
		{ key: 'received', name: 'Received', color: 'var(--success)' },
		{ key: 'cost', name: 'Material cost', color: 'var(--expense)' },
		{ key: 'selling', name: 'Selling value (expected)', color: 'var(--accent)' }
	] as const;
	type Row = { label: string; received: string | null; cost: string | null; selling: string | null };
	const prepare = (rows: Row[]) => {
		const max = Math.max(1, ...rows.flatMap((r) => SERIES.map((s) => chartNumber(r[s.key]))));
		return { rows, max };
	};
	const t = $derived(trend && prepare(trend.slice(-12).map((r) => ({ ...r, label: formatMonth(r.month) }))));
	const p = $derived(projects && prepare(projects.filter((x) => (x.material_count ?? 0) + (x.payment_count ?? 0) > 0)
		.sort((a, b) => chartNumber(b.selling ?? b.received) - chartNumber(a.selling ?? a.received)).slice(0, 8)
		.map((x) => ({ ...x, label: x.project_name }))));
</script>

{#snippet legend(row: Row | undefined)}
	<ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-subtle">
		{#each SERIES as s}{#if !row || row[s.key] !== null}<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm" style:background={s.color}></span>{s.name}</li>{/if}{/each}
	</ul>
{/snippet}

{#if t}
	<section class="card">
		<h2 class="card-title">Monthly trend</h2>
		{#if !t.rows.length}<Empty title="No transactions in this view" />{:else}
			<div class="grid gap-3 p-4 md:px-5">
				<p class="text-xs text-subtle">Highest bar: {shortMoney(t.max)}</p>
				<div class="flex h-48 items-end gap-2 overflow-x-auto border-b" aria-hidden="true">
					{#each t.rows as r}
						<div class="flex h-full min-w-12 flex-1 items-end justify-center gap-0.5">
							{#each SERIES as s}{#if r[s.key] !== null}
								<div class="w-full max-w-5 rounded-t" style:background={s.color} style:height="{(chartNumber(r[s.key]) / t.max) * 100}%" title="{s.name}: {formatMoney(r[s.key])}"></div>
							{/if}{/each}
						</div>
					{/each}
				</div>
				<div class="flex gap-2 text-center text-[11px] text-subtle" aria-hidden="true">{#each t.rows as r}<span class="min-w-12 flex-1">{r.label}</span>{/each}</div>
				{@render legend(t.rows[0])}
				<div class="sr-only"><table><caption>Monthly trend</caption>
					<tbody>{#each t.rows as r}<tr><th>{r.label}</th>{#each SERIES as s}<td>{s.name} {formatMoney(r[s.key])}</td>{/each}</tr>{/each}</tbody>
				</table></div>
			</div>
		{/if}
	</section>
{/if}
{#if p}
	<section class="card">
		<h2 class="card-title">Project comparison{(projects?.length ?? 0) > 8 ? ' (top 8)' : ''}</h2>
		{#if !p.rows.length}<Empty title="No transactions in this view" />{:else}
			<div class="grid gap-4 p-4 md:px-5">
				{#each p.rows as r}
					<div class="grid gap-1">
						<p class="truncate text-sm font-medium">{r.label}</p>
						{#each SERIES as s}{#if r[s.key] !== null}
							<div class="flex items-center gap-2">
								<div class="h-2.5 flex-1"><div class="h-full rounded-r" style:background={s.color} style:width="{(chartNumber(r[s.key]) / p.max) * 100}%"></div></div>
								<span class="money w-28 shrink-0 text-right text-xs"><span class="sr-only">{s.name}</span>{formatMoney(r[s.key])}</span>
							</div>
						{/if}{/each}
					</div>
				{/each}
				{@render legend(p.rows[0])}
			</div>
		{/if}
	</section>
{/if}
