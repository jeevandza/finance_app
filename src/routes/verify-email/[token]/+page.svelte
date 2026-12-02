<script lang="ts">
	import AuthCard from '#lib/components/AuthCard.svelte';
	let { data, form } = $props();
</script>

<AuthCard title="Confirm new email">
	{#if form}<p class="text-sm">{'ok' in form ? form.ok : form.error}</p><a class="btn btn-primary mt-4 w-full" href="/dashboard">Continue</a>
	{:else if data.newEmail}
		<form method="POST" class="grid gap-4"><p class="text-sm">Change your sign-in email to <b class="break-all">{data.newEmail}</b>?</p><button class="btn btn-primary h-12">Confirm</button></form>
	{:else}<p class="text-sm">This link has expired or was already used.</p>{/if}
</AuthCard>
