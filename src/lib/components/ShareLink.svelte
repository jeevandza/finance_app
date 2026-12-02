<script lang="ts">
	import type { FormState } from '#lib/form.ts';
	let { result }: { result: FormState | null } = $props();
	let copied = $state(false);
</script>

{#if result?.ok}
	<div role="status" class="grid gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-sm">
		<p>{result.ok}</p>
		{#if result.link}
			<div class="flex gap-2"><input class="input" readonly value={result.link} aria-label="Invitation link" onfocus={(e) => e.currentTarget.select()} />
				<button type="button" class="btn btn-outline" onclick={async () => { await navigator.clipboard.writeText(result.link!); copied = true; }}>{copied ? 'Copied' : 'Copy'}</button></div>
		{/if}
	</div>
{/if}
