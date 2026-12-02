<script lang="ts">
	import Empty from './Empty.svelte';
	import { ACTIVITY, formatDateTime } from '#lib/utils/format.ts';
	import type { Activity } from '#lib/types.ts';
	let { rows, showProject = false }: { rows: Activity[]; showProject?: boolean } = $props();
	const tone = (t: string) => t.endsWith('reversed') || t === 'user_removed' ? 'bg-expense' : t.startsWith('payment') ? 'bg-success' : t.startsWith('material') ? 'bg-warning' : 'bg-accent';
</script>

{#if !rows.length}<Empty title="No activity yet" />{:else}
	<ol class="grid p-4 md:px-5">
		{#each rows as a (a.id)}
			<li class="relative flex gap-3 pb-4 last:pb-0">
				<span class="mt-1.5 size-2.5 shrink-0 rounded-full {tone(a.activity_type)}"></span>
				<div class="min-w-0 text-sm">
					<p class="break-words"><span class="font-medium">{ACTIVITY[a.activity_type] ?? a.activity_type}</span> · {a.description}</p>
					<p class="text-xs text-subtle">{a.user_name ?? 'System'} · {formatDateTime(a.created_at)}
						{#if showProject} · <a class="underline-offset-2 hover:underline" href="/projects/{a.project_id}">{a.project_name}</a>{/if}</p>
				</div>
			</li>
		{/each}
	</ol>
{/if}
