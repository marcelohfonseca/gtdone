<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	let {
		data,
		form
	}: { data: { token: string; invalido: boolean }; form: { error?: string; token?: string } } =
		$props();
</script>

{#if data.invalido}
	<AuthShell title="Redefinir senha">
		<p class="auth-error">Link inválido ou expirado.</p>
		{#snippet footer()}
			<p class="auth-hint"><a href="/forgot-password">Solicitar um novo link</a></p>
		{/snippet}
	</AuthShell>
{:else}
	<AuthShell title="Redefinir senha" subtitle="Defina sua nova senha de acesso.">
		<form class="auth-form" method="POST" use:enhance>
			<input type="hidden" name="token" value={form?.token ?? data.token} />
			<label>
				Nova senha
				<input name="password" type="password" required minlength="8" autocomplete="new-password" />
			</label>
			<label>
				Confirmar nova senha
				<input name="confirm" type="password" required minlength="8" autocomplete="new-password" />
			</label>
			<button class="auth-btn" type="submit">Redefinir senha</button>
			{#if form?.error}
				<p class="auth-error">{form.error}</p>
			{/if}
		</form>
	</AuthShell>
{/if}
