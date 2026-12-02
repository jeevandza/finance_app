<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	let { open = $bindable(false), title, children }: { open?: boolean; title: string; children: Snippet } = $props();
	let el: HTMLDialogElement;
	$effect(() => {
		if (open && !el.open) el.showModal();
		if (!open && el.open) el.close();
	});
</script>

<!-- Bottom sheet on phones, centred dialog on wider screens. -->
<dialog bind:this={el} class="modal" onclose={() => (open = false)} onclick={(e) => e.target === el && (open = false)} aria-label={title}>
	{#if open}
		<div class="flex items-center justify-between gap-3 border-b px-4 py-3 md:px-5">
			<h2 class="text-lg font-semibold md:text-base">{title}</h2>
			<button type="button" class="icon-btn" aria-label="Close" onclick={() => (open = false)}><X class="size-5" /></button>
		</div>
		<div class="overflow-y-auto overscroll-contain p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:p-5">{@render children()}</div>
	{/if}
</dialog>
