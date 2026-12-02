<script lang="ts">
	import ActionForm from '#lib/components/ActionForm.svelte';
	import Field from '#lib/components/Field.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareLink from '#lib/components/ShareLink.svelte';
	import type { FormState } from '#lib/form.ts';
	let { data } = $props();
	let result = $state<FormState | null>(null);
	const editable = $derived(data.ctx.perms.includes('vendor_profile.edit'));
</script>

<PageHeader title="Company profile" />
<ShareLink {result} />
<section class="card p-4 md:max-w-xl md:p-5">
	<ActionForm action="?/save" class="grid gap-3" onsuccess={(r) => (result = r)}>
		{#snippet children({ pending, errors })}
			<fieldset disabled={!editable} class="grid gap-3">
				<Field label="Company name" required error={errors.business_name}><input class="input" name="business_name" value={data.company.business_name} /></Field>
				<Field label="Contact number" error={errors.contact_number}><input class="input" name="contact_number" value={data.company.contact_number ?? ''} inputmode="tel" /></Field>
				<Field label="Address" error={errors.address}><textarea class="input" name="address" value={data.company.address ?? ''}></textarea></Field>
				{#if editable}<button class="btn btn-primary h-12" disabled={pending}>Save</button>{/if}
			</fieldset>
		{/snippet}
	</ActionForm>
</section>
