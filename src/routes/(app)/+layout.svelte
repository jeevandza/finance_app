<script lang="ts">
	import { onMount } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import Activity from '@lucide/svelte/icons/activity';
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import Bell from '@lucide/svelte/icons/bell';
	import Building from '@lucide/svelte/icons/building-2';
	import Chart from '@lucide/svelte/icons/chart-column';
	import Folder from '@lucide/svelte/icons/folder-kanban';
	import Home from '@lucide/svelte/icons/layout-dashboard';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Menu from '@lucide/svelte/icons/menu';
	import PanelLeft from '@lucide/svelte/icons/panel-left';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings';
	import Shield from '@lucide/svelte/icons/shield-check';
	import Sun from '@lucide/svelte/icons/sun-moon';
	import Users from '@lucide/svelte/icons/users';
	import Store from '@lucide/svelte/icons/store';
	import Modal from '#lib/components/Modal.svelte';

	let { data, children } = $props();
	const ctx = $derived(data.ctx);
	let collapsed = $state(false);
	let more = $state(false);
	let online = $state(true);

	const items = $derived([
		{ href: '/dashboard', label: 'Dashboard', icon: Home, show: !ctx.vendor || ctx.perms.includes('dashboard.view') },
		{ href: '/vendors', label: 'Vendors', icon: Store, show: ctx.user.isSuper },
		{ href: '/projects', label: 'Projects', icon: Folder, show: !!ctx.vendor && ctx.perms.includes('projects.view') },
		{ href: '/transactions', label: 'Transactions', icon: ArrowLeftRight, show: !!ctx.vendor && ctx.perms.includes('transactions.view') },
		{ href: '/activities', label: 'Activities', icon: Activity, show: !!ctx.vendor && ctx.perms.includes('activities.view') },
		{ href: '/reports', label: 'Reports', icon: Chart, show: !!ctx.vendor && ctx.perms.includes('reports.view') },
		{ href: '/users', label: 'Users', icon: Users, show: !!ctx.vendor && ctx.perms.includes('users.view') },
		{ href: '/roles', label: 'Roles', icon: Shield, show: !!ctx.vendor && ctx.perms.includes('roles.view') },
		{ href: '/company', label: 'Company', icon: Building, show: !!ctx.vendor && ctx.perms.includes('vendor_profile.view') },
		{ href: '/settings', label: 'Settings', icon: Settings, show: true }
	].filter((i) => i.show));
	const primary = $derived(items.slice(0, 4));
	const active = (href: string) => page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);

	function toggleTheme() {
		const dark = document.documentElement.classList.toggle('dark');
		try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* private mode */ }
	}
	function toggleSidebar() {
		collapsed = !collapsed;
		try { localStorage.setItem('sidebar', collapsed ? '1' : '0'); } catch { /* private mode */ }
	}

	onMount(() => {
		try { collapsed = localStorage.getItem('sidebar') === '1'; } catch { /* private mode */ }
		online = navigator.onLine;
		// Keep figures current without a socket: refresh when visible and no form is open.
		const refresh = () => {
			if (document.visibilityState === 'visible' && navigator.onLine && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,select,textarea')) refreshAll();
		};
		const timer = setInterval(refresh, 30_000);
		const net = () => { online = navigator.onLine; if (online) refresh(); };
		document.addEventListener('visibilitychange', refresh);
		window.addEventListener('online', net);
		window.addEventListener('offline', net);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', net); window.removeEventListener('offline', net); };
	});
</script>

{#if navigating.to}<div class="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-accent"></div>{/if}
<div class="min-h-dvh md:flex">
	<aside class="sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r bg-card md:flex {collapsed ? 'w-17' : 'w-60'}">
		<div class="flex h-16 shrink-0 items-center gap-2.5 px-4"><span class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary font-bold text-on-primary">₹</span>{#if !collapsed}<span class="truncate font-semibold">{ctx.vendor?.name ?? 'Platform'}</span>{/if}</div>
		<nav aria-label="Main" class="grid gap-1 px-3 py-2">
			{#each items as i (i.href)}
				<a href={i.href} title={i.label} aria-current={active(i.href) ? 'page' : undefined}
					class="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium {active(i.href) ? 'bg-primary text-on-primary' : 'text-subtle hover:bg-muted'}">
					<i.icon class="size-4 shrink-0" /><span class={collapsed ? 'sr-only' : ''}>{i.label}</span>
				</a>
			{/each}
		</nav>
		<button class="btn btn-ghost m-3 mt-auto justify-start px-3 text-subtle" onclick={toggleSidebar} aria-label="Toggle sidebar"><PanelLeft class="size-4" />{#if !collapsed}Collapse{/if}</button>
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="sticky top-0 z-30 border-b bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
			<div class="flex h-16 items-center gap-1 px-3 md:px-6">
				{#if ctx.vendor && ctx.perms.includes('transactions.view')}
					<form action="/transactions" class="hidden md:block"><label class="relative block"><Search class="absolute top-2.5 left-3 size-4 text-subtle" /><input class="input w-72 pl-9" type="search" name="q" placeholder="Search materials, payments, projects" aria-label="Search" /></label></form>
				{/if}
				<div class="min-w-0 flex-1 md:hidden"><p class="truncate font-semibold">{ctx.vendor?.name ?? 'Platform'}</p><p class="truncate text-xs text-subtle">{ctx.user.fullName}</p></div>
				<div class="ml-auto flex items-center">
					{#if ctx.vendor && ctx.perms.includes('transactions.view')}<a class="icon-btn md:hidden" href="/transactions" aria-label="Search"><Search class="size-5" /></a>{/if}
					{#if ctx.vendor && ctx.perms.includes('activities.view')}
						<a class="icon-btn relative" href="/activities" aria-label="Notifications, {data.unread} unread"><Bell class="size-5" />{#if data.unread}<span class="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-expense px-1 text-[10px] font-semibold text-white">{data.unread > 99 ? '99+' : data.unread}</span>{/if}</a>
					{/if}
					<button class="icon-btn" onclick={toggleTheme} aria-label="Switch theme"><Sun class="size-5" /></button>
					<a href="/settings" class="ml-1 hidden max-w-40 truncate px-2 text-sm font-medium md:block">{ctx.user.fullName}</a>
					<form method="POST" action="/logout" class="hidden md:block"><button class="icon-btn" aria-label="Sign out"><LogOut class="size-4" /></button></form>
				</div>
			</div>
			{#if ctx.user.isSuper && ctx.vendor}
				<form method="POST" action="/vendors?/close" class="flex items-center justify-center gap-3 bg-warning/15 px-4 py-1 text-xs font-medium text-warning">
					Viewing {ctx.vendor.name} as Super Admin (read-only projects)<button class="btn btn-ghost h-8 underline md:h-7">Exit</button>
				</form>
			{/if}
			{#if !online}<p role="status" class="bg-warning/15 px-4 py-1.5 text-center text-xs font-medium text-warning">You are offline. Changes cannot be saved.</p>{/if}
		</header>
		<main class="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] content-start gap-4 p-4 pb-[calc(10rem+env(safe-area-inset-bottom))] md:gap-6 md:p-6 md:pb-10">
			{@render children()}
		</main>
	</div>

	<nav aria-label="Primary" class="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
		{#each primary as i (i.href)}
			<a href={i.href} aria-current={active(i.href) ? 'page' : undefined} class="grid h-16 flex-1 place-content-center justify-items-center gap-1 text-[11px] font-medium {active(i.href) ? 'text-primary' : 'text-subtle'}">
				<span class="rounded-full px-4 py-0.5 {active(i.href) ? 'bg-primary/12' : ''}"><i.icon class="size-5" /></span>{i.label}
			</a>
		{/each}
		<button onclick={() => (more = true)} class="grid h-16 flex-1 place-content-center justify-items-center gap-1 text-[11px] font-medium text-subtle"><span class="py-0.5"><Menu class="size-5" /></span>More</button>
	</nav>
	<Modal bind:open={more} title="More">
		<div class="grid gap-1">
			{#each items.slice(4) as i (i.href)}
				<a href={i.href} onclick={() => (more = false)} class="flex h-13 items-center gap-3 rounded-lg px-3 font-medium active:bg-muted"><i.icon class="size-5 text-subtle" />{i.label}</a>
			{/each}
			<form method="POST" action="/logout"><button class="flex h-13 w-full items-center gap-3 rounded-lg px-3 font-medium text-expense active:bg-muted"><LogOut class="size-5" />Sign out</button></form>
		</div>
	</Modal>
</div>
