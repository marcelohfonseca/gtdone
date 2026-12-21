<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '#lib/components/AuthShell.svelte';
	let {
		form
	}: { form: { error?: string; email?: string; enviado?: boolean; devLink?: string } } = $props();
</script>

{#if form?.enviado}
	<AuthShell title="Esqueci a senha">
		<p class="auth-note">
			Se o email estiver cadastrado, você receberá um link para redefinir sua senha. O link expira
			em 1 hora.
		</p>
		{#if form?.devLink}
			<p class="auth-hint">
				Dev (SMTP ausente): <a href={form.devLink}>abrir link de redefinição</a>
			</p>
		{/if}
		{#snippet footer()}
			<p class="auth-hint"><a href="/login">Voltar para o login</a></p>
		{/snippet}
	</AuthShell>
{:else}
	<AuthShell title="Esqueci a senha" subtitle="Enviaremos um link de redefinição para o seu email.">
		<form class="auth-form" method="POST" use:enhance>
			<label>
				Email
				<input name="email" type="email" required autocomplete="username" value={form?.email ?? ''} />
			</label>
			<button class="auth-btn" type="submit">Enviar link de redefinição</button>
			{#if form?.error}
				<p class="auth-error">{form.error}</p>
			{/if}
		</form>
		{#snippet footer()}
			<p class="auth-hint"><a href="/login">Voltar para o login</a></p>
		{/snippet}
	</AuthShell>
{/if}
