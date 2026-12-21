<script lang="ts">
	import { enhance } from '$app/forms';
	let { form }: { form: { error?: string } } = $props();
</script>

<main>
	<h1>GTDone</h1>
	<h2>Bem-vindo!</h2>
	<p>
		Quer começar com alguns itens de exemplo? Eles simulam o dia a dia de um profissional em uma
		grande empresa — áreas, contatos, projetos, ações em todas as listas, uma recorrência e um
		objetivo — para você explorar cada recurso do app com dados reais.
	</p>
	<div class="buttons">
		<form method="POST" action="?/sample" use:enhance>
			<button type="submit">Criar itens de exemplo</button>
		</form>
		<form method="POST" action="?/skip" use:enhance>
			<button type="submit" class="ghost">Não, começar do zero</button>
		</form>
	</div>
	<p class="hint">
		Não se preocupe: qualquer um dos caminhos pode ser apagado depois em Preferências › Dados.
	</p>
	{#if form?.error}
		<p class="error">{form.error}</p>
	{/if}
</main>

<style>
	main {
		font-family:
			ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
			sans-serif;
		max-width: 26rem;
		margin: 15vh auto 0 auto;
		padding: 0 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	h1,
	h2,
	p {
		margin: 0;
	}
	h2 {
		color: #1b7f5c;
	}
	p {
		color: #444;
		font-size: 0.9rem;
		line-height: 1.5;
	}
	.buttons {
		display: flex;
		gap: 0.75rem;
		flex-wrap: wrap;
		margin-top: 0.5rem;
	}
	button {
		padding: 0.55rem 1rem;
		border: none;
		border-radius: 0.375rem;
		background: #1b7f5c;
		color: white;
		font-size: 1rem;
		cursor: pointer;
	}
	button.ghost {
		background: none;
		color: #1b7f5c;
		border: 1px solid #1b7f5c;
	}
	.hint {
		color: #777;
	}
	.error {
		color: #b3261e;
	}
</style>
