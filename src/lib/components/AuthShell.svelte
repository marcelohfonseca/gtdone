<script lang="ts">
	import type { Snippet } from 'svelte';

	// Casca comum das telas de conta (login, setup, redefinição de senha, boas-vindas):
	// marca, cartão central e controles de formulário padronizados (.auth-*).
	let {
		title,
		subtitle,
		children,
		footer
	}: { title: string; subtitle?: string; children: Snippet; footer?: Snippet } = $props();
</script>

<div class="scene">
	<main class="card">
		<div class="brand">
			<span class="mark" aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
					<path d="M5 12.5l4.5 4.5L19 7.5" />
				</svg>
			</span>
			<span class="name">GTDone</span>
		</div>
		<h1>{title}</h1>
		{#if subtitle}<p class="sub">{subtitle}</p>{/if}
		{@render children()}
		{#if footer}
			<div class="foot">
				{@render footer()}
			</div>
		{/if}
	</main>
</div>

<style>
	.scene {
		min-height: 100svh;
		display: grid;
		place-items: center;
		padding: 1.5rem;
		box-sizing: border-box;
		background:
			radial-gradient(
				55rem 30rem at 85% -10%,
				color-mix(in srgb, var(--accent) 13%, transparent),
				transparent 60%
			),
			radial-gradient(
				45rem 25rem at -10% 110%,
				color-mix(in srgb, var(--accent) 9%, transparent),
				transparent 60%
			),
			var(--bg);
	}
	.card {
		width: min(24.5rem, 100%);
		box-sizing: border-box;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 1rem;
		padding: 2rem 2rem 1.75rem;
		box-shadow: 0 1.25rem 3rem rgb(0 0 0 / 0.22);
		display: flex;
		flex-direction: column;
	}
	.brand {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.6rem;
		margin-bottom: 1.1rem;
	}
	.mark {
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.7rem;
		display: grid;
		place-items: center;
		color: var(--on-accent);
		background: linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 72%, #000));
		box-shadow: 0 0.45rem 1.1rem color-mix(in srgb, var(--accent) 35%, transparent);
	}
	.mark svg {
		width: 1.35rem;
		height: 1.35rem;
	}
	.name {
		font-size: 1.15rem;
		font-weight: 700;
		letter-spacing: 0.01em;
	}
	h1 {
		margin: 0;
		text-align: center;
		font-size: 1.25rem;
		font-weight: 650;
	}
	.sub {
		margin: 0.4rem 0 0;
		text-align: center;
		color: var(--muted);
		font-size: 0.9rem;
		line-height: 1.45;
	}
	.foot {
		margin-top: 1.25rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	/* Controles de formulário das telas de conta: vêm como classes globais porque
	   o conteúdo do cartão pertence a cada página (snippet children). */
	:global(.auth-form) {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		margin-top: 1.4rem;
	}
	/* Formas empilhadas (ex.: botões do /welcome) chegam mais próximas. */
	:global(.auth-form + .auth-form) {
		margin-top: 0.35rem;
	}
	:global(.auth-form label) {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		font-size: 0.85rem;
		color: var(--muted);
	}
	:global(.auth-form input) {
		background: var(--surface-2);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		padding: 0.6rem 0.75rem;
		font-size: 1rem;
		transition:
			border-color 0.12s ease,
			box-shadow 0.12s ease;
	}
	:global(.auth-form input:focus) {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
	}
	:global(.auth-btn) {
		padding: 0.65rem 0.9rem;
		border: none;
		border-radius: 0.55rem;
		background: var(--accent);
		color: var(--on-accent);
		font-size: 1rem;
		font-weight: 600;
		cursor: pointer;
		transition: background 0.12s ease;
	}
	:global(.auth-btn:hover) {
		background: color-mix(in srgb, var(--accent) 88%, #000);
	}
	:global(.auth-btn:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	:global(.auth-btn.ghost) {
		background: transparent;
		color: var(--text);
		border: 1px solid var(--border);
	}
	:global(.auth-btn.ghost:hover) {
		background: var(--surface-2);
	}
	:global(.auth-error) {
		margin: 0;
		color: var(--danger);
		font-size: 0.9rem;
	}
	:global(.auth-info) {
		margin: 0;
		color: var(--accent);
		font-size: 0.9rem;
	}
	:global(.auth-hint) {
		margin: 0;
		font-size: 0.875rem;
		color: var(--muted);
		text-align: center;
	}
	:global(.auth-hint a),
	:global(.auth-note a) {
		color: var(--accent);
	}
	:global(.auth-note) {
		margin: 1.4rem 0 0;
		color: var(--text);
		font-size: 0.92rem;
		line-height: 1.55;
	}
</style>
