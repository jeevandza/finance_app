<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Snippet } from 'svelte';
	import type { FormState } from '#lib/form.ts';

	let { action, onsuccess, confirm, reset = false, class: klass = '', children }: {
		action: string; onsuccess?: (data: FormState) => void; confirm?: string; reset?: boolean; class?: string;
		children: Snippet<[{ pending: boolean; errors: Record<string, string>; error?: string; values?: Record<string, string> }]>;
	} = $props();
	let pending = $state(false);
	let result = $state<FormState>({});
</script>

<!-- A normal form that works without JavaScript; enhanced to stay in place and show its own errors. -->
<form method="POST" {action} novalidate class={klass} use:enhance={({ cancel }) => {
	if (pending || (confirm && !window.confirm(confirm))) return cancel();
	pending = true;
	return async ({ result: r, update }) => {
		try {
			if (r.type === 'success' || r.type === 'failure') result = (r.data ?? {}) as FormState;
			else if (r.type === 'error') result = { error: 'Could not reach the server. Nothing may have been saved.' };
			if (r.type !== 'error') await update({ reset: reset && r.type === 'success' });
			if (r.type === 'success') onsuccess?.(result);
		} finally { pending = false; }
	};
}}>
	{@render children({ pending, errors: result.errors ?? {}, error: result.error, values: result.values })}
	{#if result.error}<p role="alert" class="col-span-full rounded-lg bg-expense/10 p-3 text-sm text-expense">{result.error}</p>{/if}
</form>
