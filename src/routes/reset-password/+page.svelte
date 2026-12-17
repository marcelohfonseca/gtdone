<script lang="ts">
	import { enhance } from '$app/forms';
	let {
		data,
		form
	}: { data: { token: string; invalido: boolean }; form: { error?: string; token?: string } } =
		$props();
</script>

<main>
	<h1>GTDone</h1>
	{#if data.invalido}
		<p class="error">link inválido ou expirado</p>
		<p class="hint"><a href="/forgot-password">solicitar um novo link</a></p>
	{:else}
		<p class="subtitle">Defina sua nova senha</p>
		<form method="POST" use:enhance>
			<input type="hidden" name="token" value={form?.token ?? data.token} />
			<label>
				Nova senha
				<input name="password" type="password" required minlength="8" />
			</label>
			<label>
				Confirmar nova senha
				<input name="confirm" type="password" required minlength="8" />
			</label>
			<button type="submit">Redefinir senha</button>
			{#if form?.error}
				<p class="error">{form.error}</p>
			{/if}
		</form>
	{/if}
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
	.subtitle {
		margin: 0;
		color: #555;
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
	button:hover {
		background: #17694e;
	}
	.hint {
		margin: 0;
		font-size: 0.875rem;
	}
	a {
		color: #1b7f5c;
	}
	.error {
		color: #b3261e;
		margin: 0;
	}
</style>
