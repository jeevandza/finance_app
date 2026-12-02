<script lang="ts">
	import Filters from '#lib/components/Filters.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	import Transactions from '#lib/components/Transactions.svelte';
	let { data } = $props();
</script>

<Filters search="Search payments" />
<Transactions rows={data.rows} projectId={data.project.id} only="payment" closed={data.project.status === 'archived'} />
<Pagination current={data.page} total={data.total} size={data.size} />
