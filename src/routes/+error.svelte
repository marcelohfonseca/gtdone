<script lang="ts">
	import { page } from '$app/state';

	// Fora do layout (app) — sem contexto de preferências: o texto fica em
	// português como login/setup; a fundação do tema vem do layout raiz.
	const LABELS: Record<number, string> = {
		400: 'Requisição inválida',
		401: 'Não autenticado',
		403: 'Acesso negado',
		404: 'Não encontrado',
		405: 'Método não permitido',
		413: 'Mensagem grande demais',
		500: 'Erro interno do servidor'
	};
	const label = $derived(LABELS[page.status] ?? 'Erro');
	const message = $derived(page.error?.message?.trim() || label);
</script>

<div class="errorpage">
	<h1>{page.status}</h1>
	<p class="label">{label}</p>
	<p class="message">{message}</p>
	<a href="/">{page.status === 401 ? 'Entrar' : 'Voltar ao app'}</a>
</div>

<style>
	.errorpage {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		padding: 2rem;
		text-align: center;
	}
	h1 {
		font-size: 3.5rem;
		font-weight: 300;
		color: var(--muted);
		margin: 0;
	}
	.label {
		font-size: 1.1rem;
		color: var(--text);
		margin: 0;
	}
	.message {
		font-size: 0.9rem;
		color: var(--muted);
		max-width: 34rem;
		margin: 0 0 1rem;
		overflow-wrap: anywhere;
	}
	a {
		color: var(--accent);
		text-decoration: none;
		border-bottom: 1px solid transparent;
		padding-bottom: 1px;
	}
	a:hover {
		border-bottom-color: var(--accent);
	}
</style>
