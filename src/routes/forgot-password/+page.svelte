<script lang="ts">
	import { enhance } from '$app/forms';
	let {
		form
	}: { form: { error?: string; email?: string; enviado?: boolean; devLink?: string } } = $props();
</script>

<main>
	<h1>GTDone</h1>
	{#if form?.enviado}
		<p class="info">
			Se o email estiver cadastrado, você receberá um link para redefinir sua senha. O link expira
			em 1 hora.
		</p>
		{#if form?.devLink}
			<p class="dev">
				Dev (SMTP ausente): <a href={form.devLink}>abrir link de redefinição</a>
			</p>
		{/if}
		<p class="hint"><a href="/login">voltar para o login</a></p>
	{:else}
		<p class="subtitle">Esqueci a senha</p>
		<form method="POST" use:enhance>
			<label>
				Email
				<input name="email" type="email" required value={form?.email ?? ''} />
			</label>
			<button type="submit">Enviar link de redefinição</button>
			{#if form?.error}
				<p class="error">{form.error}</p>
			{/if}
		</form>
		<p class="hint"><a href="/login">voltar para o login</a></p>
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
	.info {
		margin: 0;
		color: #1b7f5c;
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
	.dev {
		margin: 0;
		font-size: 0.875rem;
	}
</style>
