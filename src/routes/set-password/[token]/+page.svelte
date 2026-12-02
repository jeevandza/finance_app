<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Field from '#lib/components/Field.svelte';
	let { data } = $props();
</script>

<AuthCard title={data.invite ? 'Welcome' : 'New password'} subtitle={data.email}>
	{#if !data.valid}
		<p class="text-sm">This link has expired or was already used. Ask your administrator for a new invitation, or <a class="text-primary underline" href="/forgot-password">reset your password</a>.</p>
	{:else}
		<ActionForm action="" class="grid gap-4">
			{#snippet children({ pending, errors })}
				<Field label="Password" hint="At least 8 characters" error={errors.password}><input class="input" type="password" name="password" autocomplete="new-password" /></Field>
				<Field label="Confirm password" error={errors.confirm}><input class="input" type="password" name="confirm" autocomplete="new-password" /></Field>
				<button class="btn btn-primary h-12" disabled={pending}>Save and sign in</button>
			{/snippet}
		</ActionForm>
	{/if}
</AuthCard>
