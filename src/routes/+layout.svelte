<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}

<style>
	/* Fundação do tema: variáveis e base de body/inputs no layout raiz para valer
	   em TODAS as rotas — inclusive as públicas (login, setup, redefinição de senha),
	   que ficam fora do grupo (app) mas recebem data-theme do hooks no primeiro render. */
	:global(:root) {
		--bg: #15171c;
		--surface: #1d2027;
		--surface-2: #272b34;
		--border: #2f343e;
		--text: #e6e8ec;
		--muted: #8a919e;
		--accent-base: #4fb98a;
		--accent: var(--accent-pick, var(--accent-base));
		--danger: #ef6b6b;
		/* Texto sobre fundos de destaque: o verde base (claro) pede texto escuro (WCAG ≥ 4.5). */
		--on-accent: #15171c;
		--star: #e8b400;
		--row-pad: 0.45rem;
		--row-font: 0.98rem;
		--row-gap: 0.55rem;
	}
	/* A barra de rolagem tem espaço reservado sempre: conteúdo que cruza o fundo
	   da página não muda a largura útil da janela (nada "anda" ao trocar de aba). */
	:global(html) {
		scrollbar-gutter: stable;
	}
	:global(:root[data-theme='light']) {
		--bg: #f6f7f9;
		--surface: #ffffff;
		--surface-2: #eceef2;
		--border: #dde0e6;
		--text: #1c1f26;
		--muted: #6b7280;
		--accent-base: #1b7f5c;
		--danger: #c0392b;
		--star: #e8b400;
		/* O verde base (escuro) aceita texto branco. */
		--on-accent: #fff;
	}
	@media (prefers-color-scheme: light) {
		:global(:root:not([data-theme='dark']):not([data-theme='light'])),
		:global(:root[data-theme='system']) {
			--bg: #f6f7f9;
			--surface: #ffffff;
			--surface-2: #eceef2;
			--border: #dde0e6;
			--text: #1c1f26;
			--muted: #6b7280;
			--accent-base: #1b7f5c;
			--danger: #c0392b;
			--star: #e8b400;
			--on-accent: #fff;
		}
	}
	/* Cores de destaque escolhíveis: o texto sobre elas (--on-accent) garante contraste
	   WCAG ≥ 4.5 em ambas as direções. Azul, roxo e vermelho escureceram levemente
	   (nenhum texto legível sobre os tons originais); os demais seguem com o tom
	   escolhido e o texto certo por cima. */
	:global(:root[data-accent='blue']) { --accent-pick: #2e74de; --on-accent: #fff; }
	:global(:root[data-accent='purple']) { --accent-pick: #895ae0; --on-accent: #fff; }
	:global(:root[data-accent='pink']) { --accent-pick: #d9548f; --on-accent: #15171c; }
	:global(:root[data-accent='red']) { --accent-pick: #d6403a; --on-accent: #fff; }
	:global(:root[data-accent='orange']) { --accent-pick: #d97a22; --on-accent: #15171c; }
	:global(:root[data-accent='yellow']) { --accent-pick: #b8991a; --on-accent: #15171c; }
	:global(:root[data-accent='teal']) { --accent-pick: #2a9db0; --on-accent: #15171c; }
	:global(:root[data-accent='gray']) { --accent-pick: #6f7785; --on-accent: #fff; }
	:global(:root[data-density='compact']) {
		--row-pad: 0.24rem;
		--row-font: 0.9rem;
		--row-gap: 0.4rem;
	}
	:global(body) {
		margin: 0;
		background: var(--bg);
		color: var(--text);
		font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
		line-height: 1.5;
	}
	:global(input, select, textarea) {
		background: var(--surface);
		color: inherit;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		padding: 0.45rem 0.6rem;
		font: inherit;
	}
	:global(button) {
		font: inherit;
	}
</style>
