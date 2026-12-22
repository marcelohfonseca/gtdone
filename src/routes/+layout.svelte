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
		/* Âmbar de aviso (fundo de indicador, ex.: projeto sem próxima ação) e o
		   texto legível sobre ele (o vermelho claro do escuro também pede texto escuro). */
		--warn: #c08a2b;
		--on-warn: #15171c;
		--on-danger: #15171c;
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
		/* A matiz verde do tema claro é o verde base (mais escuro), não a do escuro. */
		--hue-green: #1b7f5c;
		--on-hue-green: #fff;
		/* Tema claro escurece o âmbar de aviso (fundo sobre branco) como faz com o verde. */
		--warn: #a06a17;
		--on-warn: #fff;
		--on-danger: #fff;
	}
	@media (prefers-color-scheme: light) {
		:global(:root:not([data-theme])),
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
			--hue-green: #1b7f5c;
			--on-hue-green: #fff;
			--warn: #a06a17;
			--on-warn: #fff;
			--on-danger: #fff;
		}
	}
	/* Matizes nomeadas (áreas/contextos/pessoas e destaque): cada tema traduz o nome no seu tom.
	   Nos temas padrão os valores seguem os destaques escolhíveis atuais (mesma aparência de sempre). */
	:global(:root) {
		--hue-green: #4fb98a;
		--on-hue-green: #15171c;
		--hue-blue: #2e74de;
		--on-hue-blue: #fff;
		--hue-purple: #895ae0;
		--on-hue-purple: #fff;
		--hue-pink: #d9548f;
		--on-hue-pink: #15171c;
		--hue-red: #d6403a;
		--on-hue-red: #fff;
		--hue-orange: #d97a22;
		--on-hue-orange: #15171c;
		--hue-yellow: #b8991a;
		--on-hue-yellow: #15171c;
		--hue-teal: #2a9db0;
		--on-hue-teal: #15171c;
		--hue-gray: #6f7785;
		--on-hue-gray: #fff;
	}
	/* Cores de destaque escolhíveis: cada uma segue a matiz do tema; o texto sobre ela
	   (--on-accent/--on-hue) garante contraste WCAG ≥ 4.5 em todas as paletas. */
	:global(:root[data-accent='green']) { --accent-pick: var(--hue-green); --on-accent: var(--on-hue-green); }
	:global(:root[data-accent='blue']) { --accent-pick: var(--hue-blue); --on-accent: var(--on-hue-blue); }
	:global(:root[data-accent='purple']) { --accent-pick: var(--hue-purple); --on-accent: var(--on-hue-purple); }
	:global(:root[data-accent='pink']) { --accent-pick: var(--hue-pink); --on-accent: var(--on-hue-pink); }
	:global(:root[data-accent='red']) { --accent-pick: var(--hue-red); --on-accent: var(--on-hue-red); }
	:global(:root[data-accent='orange']) { --accent-pick: var(--hue-orange); --on-accent: var(--on-hue-orange); }
	:global(:root[data-accent='yellow']) { --accent-pick: var(--hue-yellow); --on-accent: var(--on-hue-yellow); }
	:global(:root[data-accent='teal']) { --accent-pick: var(--hue-teal); --on-accent: var(--on-hue-teal); }
	:global(:root[data-accent='gray']) { --accent-pick: var(--hue-gray); --on-accent: var(--on-hue-gray); }

	/* Paletas nomeadas — valores públicos das respectivas paletas, contrastes validados:
	   Catppuccin © Catppuccin (MIT, github.com/catppuccin/catppuccin);
	   Dracula © Dracula Theme (MIT, github.com/dracula/dracula-theme);
	   Tokyo Night © Enkia/folke (MIT, github.com/enkia/tokyo-night-vscode-theme).
	   Matizes pastel levam a tinta da própria paleta; tons escuros levam branco.
	   --warn segue o amarelo da paleta (âmbar escurecido nas claras, ex.: Latte);
	   --on-warn/--on-danger levam a base da paleta nas escuras, branco nas claras. */
	:global(:root[data-theme='catppuccin-latte']) {
		--bg: #e6e9ef;
		--surface: #eff1f5;
		--surface-2: #ccd0da;
		--border: #bcc0cc;
		--text: #4c4f69;
		--muted: #646673;
		--danger: #ba1033;
		--star: #df8e1d;
		--accent-base: #40a02f;
		--on-accent: #1c1f26;
		/* Paleta clara: o amarelo oficial (#df8e1d) é claro demais como fundo do
		   indicador sobre a superfice da paleta — o âmbar escurecido assume. */
		--warn: #c07a10;
		--on-warn: #1c1f26;
		--on-danger: #eff1f5;
		--hue-green: #40a02f; --on-hue-green: #1c1f26;
		--hue-blue: #1e66f5; --on-hue-blue: #fff;
		--hue-purple: #8839ef; --on-hue-purple: #fff;
		--hue-pink: #ea76cb; --on-hue-pink: #1c1f26;
		--hue-red: #d20f39; --on-hue-red: #fff;
		--hue-orange: #fe640b; --on-hue-orange: #1c1f26;
		--hue-yellow: #df8e1d; --on-hue-yellow: #1c1f26;
		--hue-teal: #148087; --on-hue-teal: #fff;
		--hue-gray: #8c8fa1; --on-hue-gray: #1c1f26;
	}
	:global(:root[data-theme='catppuccin-frappe']) {
		--bg: #292c3c;
		--surface: #303446;
		--surface-2: #414559;
		--border: #51576d;
		--text: #c6d0f5;
		--muted: #8e98bb;
		--danger: #e78284;
		--star: #e5c890;
		--accent-base: #a6d189;
		--on-accent: #303446;
		--warn: #e5c890;
		--on-warn: #303446;
		--on-danger: #303446;
		--hue-green: #a6d189; --on-hue-green: #303446;
		--hue-blue: #8caaee; --on-hue-blue: #303446;
		--hue-purple: #ca9ee6; --on-hue-purple: #303446;
		--hue-pink: #f4b8e4; --on-hue-pink: #303446;
		--hue-red: #e78284; --on-hue-red: #303446;
		--hue-orange: #ef992d; --on-hue-orange: #303446;
		--hue-yellow: #e5c890; --on-hue-yellow: #303446;
		--hue-teal: #81c8be; --on-hue-teal: #303446;
		--hue-gray: #949cbb; --on-hue-gray: #303446;
	}
	:global(:root[data-theme='catppuccin-macchiato']) {
		--bg: #1e2030;
		--surface: #24273a;
		--surface-2: #363a4f;
		--border: #494d64;
		--text: #cad3f5;
		--muted: #8087a2;
		--danger: #ed8796;
		--star: #eed49f;
		--accent-base: #a6da95;
		--on-accent: #24273a;
		--warn: #eed49f;
		--on-warn: #24273a;
		--on-danger: #24273a;
		--hue-green: #a6da95; --on-hue-green: #24273a;
		--hue-blue: #8aadf4; --on-hue-blue: #24273a;
		--hue-purple: #c6a0f6; --on-hue-purple: #24273a;
		--hue-pink: #f5bde6; --on-hue-pink: #24273a;
		--hue-red: #ed8796; --on-hue-red: #24273a;
		--hue-orange: #f5a97f; --on-hue-orange: #24273a;
		--hue-yellow: #eed49f; --on-hue-yellow: #24273a;
		--hue-teal: #8bd5ca; --on-hue-teal: #24273a;
		--hue-gray: #939ab7; --on-hue-gray: #24273a;
	}
	:global(:root[data-theme='catppuccin-mocha']) {
		--bg: #181825;
		--surface: #1e1e2e;
		--surface-2: #313244;
		--border: #45475a;
		--text: #cdd6f4;
		--muted: #7f849c;
		--danger: #f38ba8;
		--star: #f9e2af;
		--accent-base: #a6e3a1;
		--on-accent: #1e1e2e;
		--warn: #f9e2af;
		--on-warn: #1e1e2e;
		--on-danger: #1e1e2e;
		--hue-green: #a6e3a1; --on-hue-green: #1e1e2e;
		--hue-blue: #89b4fa; --on-hue-blue: #1e1e2e;
		--hue-purple: #cba6f7; --on-hue-purple: #1e1e2e;
		--hue-pink: #f5c2e7; --on-hue-pink: #1e1e2e;
		--hue-red: #f38ba8; --on-hue-red: #1e1e2e;
		--hue-orange: #fab387; --on-hue-orange: #1e1e2e;
		--hue-yellow: #f9e2af; --on-hue-yellow: #1e1e2e;
		--hue-teal: #94e2d5; --on-hue-teal: #1e1e2e;
		--hue-gray: #9399b2; --on-hue-gray: #1e1e2e;
	}
	:global(:root[data-theme='dracula']) {
		--bg: #282a36;
		--surface: #2f323e;
		--surface-2: #44475a;
		--border: #565b6e;
		--text: #f8f8f2;
		--muted: #9298c2;
		--danger: #ff5555;
		--star: #f1fa8c;
		--accent-base: #50fa7b;
		--on-accent: #282a36;
		/* O amarelo oficial (#f1fa8c) é pálido demais como fundo de indicador:
		   âmbar de destaque mais encorpado, texto na base da paleta. */
		--warn: #e6c890;
		--on-warn: #282a36;
		--on-danger: #282a36;
		--hue-green: #50fa7b; --on-hue-green: #282a36;
		--hue-blue: #6272a4; --on-hue-blue: #fff;
		--hue-purple: #bd93f9; --on-hue-purple: #282a36;
		--hue-pink: #ff79c6; --on-hue-pink: #282a36;
		--hue-red: #ff5555; --on-hue-red: #282a36;
		--hue-orange: #ffb86c; --on-hue-orange: #282a36;
		--hue-yellow: #f1fa8c; --on-hue-yellow: #282a36;
		--hue-teal: #8be9fd; --on-hue-teal: #282a36;
		--hue-gray: #6272a4; --on-hue-gray: #fff;
	}
	:global(:root[data-theme='tokyo-night']) {
		--bg: #1a1b26;
		--surface: #1e202e;
		--surface-2: #292e42;
		--border: #3b4261;
		--text: #c0caf5;
		--muted: #8286a5;
		--danger: #f7768e;
		--star: #e0af68;
		--accent-base: #9ece6a;
		--on-accent: #1a1b26;
		--warn: #e0af68;
		--on-warn: #1a1b26;
		--on-danger: #1a1b26;
		--hue-green: #9ece6a; --on-hue-green: #1a1b26;
		--hue-blue: #7aa2f7; --on-hue-blue: #1a1b26;
		--hue-purple: #9d7cd8; --on-hue-purple: #1a1b26;
		--hue-pink: #ff007c; --on-hue-pink: #1a1b26;
		--hue-red: #f7768e; --on-hue-red: #1a1b26;
		--hue-orange: #ff9e64; --on-hue-orange: #1a1b26;
		--hue-yellow: #e0af68; --on-hue-yellow: #1a1b26;
		--hue-teal: #2ac3de; --on-hue-teal: #1a1b26;
		--hue-gray: #6a7095; --on-hue-gray: #fff;
	}
	:global(:root[data-theme='tokyo-night-storm']) {
		--bg: #24283b;
		--surface: #292e42;
		--surface-2: #2f334d;
		--border: #414868;
		--text: #c0caf5;
		--muted: #868eb7;
		--danger: #f7768e;
		--star: #e0af68;
		--accent-base: #9ece6a;
		--on-accent: #24283b;
		--warn: #e0af68;
		--on-warn: #24283b;
		--on-danger: #24283b;
		--hue-green: #9ece6a; --on-hue-green: #24283b;
		--hue-blue: #7aa2f7; --on-hue-blue: #24283b;
		--hue-purple: #8468b5; --on-hue-purple: #fff;
		--hue-pink: #e0006d; --on-hue-pink: #fff;
		--hue-red: #f7768e; --on-hue-red: #24283b;
		--hue-orange: #ff9e64; --on-hue-orange: #24283b;
		--hue-yellow: #e0af68; --on-hue-yellow: #24283b;
		--hue-teal: #2ac3de; --on-hue-teal: #24283b;
		--hue-gray: #6a7095; --on-hue-gray: #fff;
	}
	:global(:root[data-theme='tokyo-night-day']) {
		--bg: #e1e2e7;
		--surface: #eceef4;
		--surface-2: #d0d5e3;
		--border: #c4c8da;
		--text: #3760bf;
		--muted: #595f94;
		--danger: #d82959;
		--star: #8c6c3e;
		--accent-base: #587539;
		--on-accent: #fff;
		--warn: #8c6c3e;
		--on-warn: #fff;
		--on-danger: #fff;
		--hue-green: #587539; --on-hue-green: #fff;
		--hue-blue: #2a73ce; --on-hue-blue: #fff;
		--hue-purple: #9251e7; --on-hue-purple: #fff;
		--hue-pink: #d20065; --on-hue-pink: #fff;
		--hue-red: #d82959; --on-hue-red: #fff;
		--hue-orange: #b15c00; --on-hue-orange: #fff;
		--hue-yellow: #8c6c3e; --on-hue-yellow: #fff;
		--hue-teal: #007197; --on-hue-teal: #fff;
		--hue-gray: #a1a6c3; --on-hue-gray: #1c1f26;
	}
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
