<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { onMount } from 'svelte';
	import ActivityList from '#lib/components/ActivityList.svelte';
	import Filters from '#lib/components/Filters.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	let { data } = $props();
	onMount(() => { invalidate('app:shell'); });
</script>

<PageHeader title="Activities" />
<Filters projects={data.projects} />
<div class="card"><ActivityList rows={data.rows} showProject /><Pagination current={data.page} total={data.total} size={25} /></div>
