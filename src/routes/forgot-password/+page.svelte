<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Field from '#lib/components/Field.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	let { form } = $props();
</script>

<AuthCard title="Reset password">
	{#if form && 'ok' in form}<ShareLink result={{ ok: form.ok }} />{:else}
		<ActionForm action="" class="grid gap-4">
			{#snippet children({ pending, errors })}
				<Field label="Email" error={errors.email}><input class="input" type="email" name="email" autocomplete="email" /></Field>
				<button class="btn btn-primary h-12" disabled={pending}>Send reset link</button>
			{/snippet}
		</ActionForm>
	{/if}
	<p class="mt-4 text-center text-sm"><a class="text-primary hover:underline" href="/login">Back to sign in</a></p>
</AuthCard>
