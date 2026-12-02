<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Report from '#lib/components/Report.svelte';
	let { data } = $props();
</script>

<PageHeader title="Reports" subtitle={data.company} />
<Report {data} />
