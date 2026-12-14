<script lang="ts">
	import { enhance } from '$app/forms';
	let {
		data,
		form
	}: { data: { redefinida: boolean }; form: { error?: string; email?: string } } = $props();
</script>

<main>
	<h1>GTDone</h1>
	<form method="POST" use:enhance>
		<label>
			Email
			<input name="email" type="email" required value={form?.email ?? ''} />
		</label>
		<label>
			Senha
			<input name="password" type="password" required />
		</label>
		<button type="submit">Entrar</button>
		{#if form?.error}
			<p class="error">{form.error}</p>
		{/if}
		{#if data.redefinida}
			<p class="info">senha redefinida; entre com sua nova senha</p>
		{/if}
	</form>
	<p class="hint"><a href="/forgot-password">esqueci a senha</a></p>
</main>

<style>
	main {
		font-family:
			ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
			sans-serif;
		max-width: 24rem;
		margin: 15vh auto 0 auto;
		padding: 0 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-top: 1rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.875rem;
	}
	input {
		padding: 0.5rem 0.75rem;
		border: 1px solid #ccc;
		border-radius: 0.375rem;
		font-size: 1rem;
	}
	button {
		padding: 0.55rem;
		border: none;
		border-radius: 0.375rem;
		background: #1b7f5c;
		color: white;
		font-size: 1rem;
		cursor: pointer;
	}
	.error {
		color: #b3261e;
		margin: 0;
	}
	.info {
		color: #1b7f5c;
		margin: 0;
	}
	.hint {
		margin: 0;
		font-size: 0.875rem;
	}
	a {
		color: #1b7f5c;
	}
</style>
