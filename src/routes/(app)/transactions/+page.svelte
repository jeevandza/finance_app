<script lang="ts">
	import Filters from '#lib/components/Filters.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	import Transactions from '#lib/components/Transactions.svelte';
	let { data } = $props();
</script>

<PageHeader title="Transactions" subtitle="{data.total} entries" />
<Filters projects={data.projects} search="Search item, supplier, reference, project" kind />
<Transactions rows={data.rows} projects={data.projects} showProject />
<Pagination current={data.page} total={data.total} size={data.size} />
