<script lang="ts">
	import { page } from '$app/state';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { PROJECT_STATUS } from '#lib/utils/format.ts';
	let { data, children } = $props();
	const base = $derived(`/projects/${data.project.id}`);
	const tabs = $derived([
		['', 'Overview', 'projects.view'], ['/materials', 'Materials', 'materials.view'], ['/payments', 'Payments', 'payments.view'],
		['/activities', 'Activities', 'activities.view'], ['/reports', 'Reports', 'reports.view'], ['/members', 'Members', 'projects.edit']
	].filter(([, , perm]) => data.ctx.perms.includes(perm)));
</script>

<PageHeader title={data.project.name} subtitle="{data.project.customer_name} · {PROJECT_STATUS[data.project.status]}" />
<nav aria-label="Project sections" class="-mx-4 flex overflow-x-auto border-b px-4 md:mx-0 md:px-0">
	{#each tabs as [path, label]}
		{@const on = page.url.pathname === base + path}
		<a href={base + path} aria-current={on ? 'page' : undefined} class="flex h-11 shrink-0 items-center border-b-2 px-3.5 text-sm font-medium {on ? 'border-primary text-primary' : 'border-transparent text-subtle'}">{label}</a>
	{/each}
</nav>
{@render children()}
