<script lang="ts">
	import ActivityList from '#lib/components/ActivityList.svelte';
	import Filters from '#lib/components/Filters.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	let { data } = $props();
</script>

<Filters />
<div class="card"><ActivityList rows={data.rows} /><Pagination current={data.page} total={data.total} size={25} /></div>
