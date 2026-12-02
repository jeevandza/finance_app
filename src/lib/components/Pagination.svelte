<script lang="ts">
	import { page } from '$app/state';
	let { current, total, size }: { current: number; total: number; size: number } = $props();
	const pages = $derived(Math.max(1, Math.ceil(total / size)));
	function link(n: number) {
		const p = new URLSearchParams(page.url.searchParams.toString());
		p.set('page', String(n));
		return `?${p}`;
	}
</script>

{#if total > size || current > 0}
	<nav aria-label="Pagination" class="flex items-center justify-between gap-3 border-t p-3 text-sm text-subtle">
		<span>Page {current + 1} of {pages}</span>
		<span class="flex gap-2">
			{#if current > 0}<a class="btn btn-outline" href={link(current - 1)}>Previous</a>{/if}
			{#if current + 1 < pages}<a class="btn btn-outline" href={link(current + 1)}>Next</a>{/if}
		</span>
	</nav>
{/if}
