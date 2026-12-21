<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	let {
		data,
		form
	}: { data: { hasAccount: boolean }; form: { error?: string; email?: string } } = $props();
</script>

{#if data.hasAccount}
	<AuthShell title="Conta já criada" subtitle="O GTDone é de usuário único: uma conta por instalação.">
		<p class="auth-note">
			Este GTDone já tem uma conta — entre com o email e a senha dela para continuar. Para
			começar de novo com outra conta, apague os dados em <strong>Preferências › Dados</strong> (um
			backup é feito antes) e o app volta a oferecer a criação.
		</p>
		{#snippet footer()}
			<p class="auth-hint"><a href="/login">Voltar para o login</a></p>
		{/snippet}
	</AuthShell>
{:else}
	<AuthShell title="Criar conta" subtitle="Primeiro uso: defina o email e a senha da sua conta única.">
		<form class="auth-form" method="POST" use:enhance>
			<label>
				Email
				<input name="email" type="email" required autocomplete="username" value={form?.email ?? ''} />
			</label>
			<label>
				Senha (mínimo 8 caracteres)
				<input name="password" type="password" required minlength={8} autocomplete="new-password" />
			</label>
			<button class="auth-btn" type="submit">Criar conta</button>
			{#if form?.error}
				<p class="auth-error">{form.error}</p>
			{/if}
		</form>
		{#snippet footer()}
			<p class="auth-hint">Já tem uma conta? <a href="/login">Entrar</a></p>
		{/snippet}
	</AuthShell>
{/if}
