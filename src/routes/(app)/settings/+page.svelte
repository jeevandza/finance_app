<script lang="ts">
	import { onMount } from 'svelte';
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import { install } from '#lib/install.svelte.ts';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let result = $state<FormState | null>(null);
	let theme = $state('system');
	let device = $state<'installed' | 'ios' | 'other'>('other');
	onMount(() => {
		try { theme = localStorage.getItem('theme') ?? 'system'; } catch { /* private mode */ }
		const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
		device = standalone ? 'installed' : /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'other';
	});
	function setTheme(t: string) {
		theme = t;
		try { localStorage.setItem('theme', t); } catch { /* private mode */ }
		document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));
	}
</script>

<PageHeader title="Settings" subtitle="{data.ctx.user.email} · {data.ctx.user.isSuper ? 'Super Admin' : data.ctx.user.roleName}" />
<ShareLink {result} />
<div class="grid gap-4 md:max-w-xl">
	<section class="card p-4 md:p-5">
		<ActionForm action="?/profile" class="grid gap-3" onsuccess={(r) => (result = r)}>
			{#snippet children({ pending })}<Field label="Your name"><input class="input" name="full_name" value={data.ctx.user.fullName} /></Field><button class="btn btn-primary" disabled={pending}>Save</button>{/snippet}
		</ActionForm>
	</section>
	<section class="card p-4 md:p-5"><h2 class="mb-3 text-sm font-semibold">Change password</h2>
		<ActionForm action="?/password" reset class="grid gap-3" onsuccess={(r) => (result = r)}>
			{#snippet children({ pending, errors })}
				<Field label="Current password"><input class="input" type="password" name="current" autocomplete="current-password" /></Field>
				<Field label="New password" error={errors.password}><input class="input" type="password" name="password" autocomplete="new-password" /></Field>
				<Field label="Confirm new password" error={errors.confirm}><input class="input" type="password" name="confirm" autocomplete="new-password" /></Field>
				<button class="btn btn-outline" disabled={pending}>Change password</button>
			{/snippet}
		</ActionForm>
	</section>
	<section class="card p-4 md:p-5"><h2 class="mb-3 text-sm font-semibold">Change email</h2>
		<ActionForm action="?/email" reset class="grid gap-3" onsuccess={(r) => (result = r)}>
			{#snippet children({ pending, errors })}
				<Field label="New email" error={errors.email}><input class="input" type="email" name="email" /></Field>
				<Field label="Current password"><input class="input" type="password" name="current" autocomplete="current-password" /></Field>
				<button class="btn btn-outline" disabled={pending}>Send confirmation link</button>
			{/snippet}
		</ActionForm>
	</section>
	<section class="card p-4 md:p-5"><h2 class="mb-3 text-sm font-semibold">Theme</h2>
		<div class="grid grid-cols-3 gap-2">{#each ['light', 'dark', 'system'] as t}<button class="btn capitalize {theme === t ? 'btn-primary' : 'btn-outline'}" aria-pressed={theme === t} onclick={() => setTheme(t)}>{t}</button>{/each}</div>
	</section>
	<section class="card p-4 md:p-5"><h2 class="mb-2 text-sm font-semibold">Install on this device</h2>
		{#if device === 'installed'}<p class="text-sm text-subtle">The app is installed.</p>
		{:else if install.prompt}<button class="btn btn-primary" onclick={() => install.run()}>Install app</button>
		{:else if device === 'ios'}<p class="text-sm">In Safari tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>
		{:else}<p class="text-sm text-subtle">Open the browser menu and choose “Install app” or “Add to Home screen”, if offered.</p>{/if}
	</section>
</div>
