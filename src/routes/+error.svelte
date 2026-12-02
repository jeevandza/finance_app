<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="grid min-h-[60dvh] place-items-center p-6 text-center">
	<div class="grid justify-items-center gap-3">
		<h1 class="text-3xl font-semibold">{page.status}</h1>
		<p class="text-subtle">{page.error?.message}</p>
		<a class="btn btn-primary" href="/dashboard">Go to dashboard</a>
	</div>
</main>
