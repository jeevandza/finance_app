<script lang="ts">
	import Field from './Field.svelte';
	import type { Option } from '#lib/types.ts';
	let { projectId, projects, error }: { projectId?: string; projects: (Option & { status?: string })[]; error?: string } = $props();
</script>

{#if projectId}<input type="hidden" name="project_id" value={projectId} />{:else}
	<Field label="Project" required class="col-span-2" {error}>
		<select class="input" name="project_id">
			<option value="">Choose a project</option>
			{#each projects.filter((p) => p.status !== 'archived') as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
		</select>
	</Field>
{/if}
