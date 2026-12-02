<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { install } from '#lib/install.svelte.ts';
	let { children } = $props();
	onMount(() => install.listen()); // Chrome fires the install event early, so listen at the root
</script>

{@render children()}
