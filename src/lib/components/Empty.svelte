<script lang="ts">
	let { title, hint }: { title: string; hint?: string } = $props();
</script>

<div class="grid justify-items-center gap-1 px-4 py-10 text-center">
	<p class="font-medium">{title}</p>
	{#if hint}<p class="max-w-sm text-sm text-subtle">{hint}</p>{/if}
</div>
