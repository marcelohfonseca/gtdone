<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	let { form }: { form: { error?: string } } = $props();
</script>

<AuthShell
	title="Bem-vindo!"
	subtitle="Quer começar com alguns itens de exemplo? Eles simulam o dia a dia de um profissional
		em uma grande empresa — áreas, contatos, projetos, ações em todas as listas, uma
		recorrência e um objetivo — para você explorar cada recurso do app com dados reais."
>
	<form class="auth-form" method="POST" action="?/sample" use:enhance>
		<button class="auth-btn" type="submit">Criar itens de exemplo</button>
	</form>
	<form class="auth-form" method="POST" action="?/skip" use:enhance>
		<button class="auth-btn ghost" type="submit">Não, começar do zero</button>
	</form>
	{#if form?.error}
		<p class="auth-error">{form.error}</p>
	{/if}
	{#snippet footer()}
		<p class="auth-hint">
			Não se preocupe: qualquer um dos caminhos pode ser apagado depois em Preferências › Dados.
		</p>
	{/snippet}
</AuthShell>
