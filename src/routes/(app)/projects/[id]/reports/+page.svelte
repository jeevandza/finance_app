<script lang="ts">
	import Report from '#lib/components/Report.svelte';
	let { data } = $props();
</script>

<Report {data} projectId={data.project.id} />
