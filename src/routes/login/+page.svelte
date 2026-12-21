<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	let {
		data,
		form
	}: { data: { redefinida: boolean }; form: { error?: string; email?: string } } = $props();
</script>

<AuthShell title="Entrar" subtitle="Sua conta GTDone neste dispositivo">
	<form class="auth-form" method="POST" use:enhance>
		<label>
			Email
			<input
				name="email"
				type="email"
				required
				autocomplete="username"
				value={form?.email ?? ''}
			/>
		</label>
		<label>
			Senha
			<input name="password" type="password" required autocomplete="current-password" />
		</label>
		<button class="auth-btn" type="submit">Entrar</button>
		{#if form?.error}
			<p class="auth-error">{form.error}</p>
		{/if}
		{#if data.redefinida}
			<p class="auth-info">Senha redefinida — entre com sua nova senha.</p>
		{/if}
	</form>
	{#snippet footer()}
		<p class="auth-hint"><a href="/forgot-password">Esqueci a senha</a></p>
		<p class="auth-hint">Primeiro acesso? <a href="/setup">Criar conta</a></p>
	{/snippet}
</AuthShell>
