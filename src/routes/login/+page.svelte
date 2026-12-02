<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Field from '#lib/components/Field.svelte';
</script>

<AuthCard title="Sign in" subtitle="Projects, materials and payments">
	<ActionForm action="" class="grid gap-4">
		{#snippet children({ pending, errors, values })}
			<Field label="Email" error={errors.email}><input class="input" type="email" name="email" autocomplete="username" value={values?.email ?? ''} /></Field>
			<Field label="Password" error={errors.password}><input class="input" type="password" name="password" autocomplete="current-password" /></Field>
			<button class="btn btn-primary h-12" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
		{/snippet}
	</ActionForm>
	<p class="mt-4 text-center text-sm"><a class="text-primary hover:underline" href="/forgot-password">Forgot password?</a></p>
</AuthCard>
