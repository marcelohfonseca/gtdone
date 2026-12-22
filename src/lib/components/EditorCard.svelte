<script lang="ts">
	import type { Snippet } from 'svelte';
	import PropIcon from './PropIcon.svelte';
	import { useT } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';

	let {
		form = $bindable(),
		areaColor = null,
		onsubmit,
		onclose,
		main,
		side
	}: {
		form?: HTMLFormElement;
		areaColor?: string | null;
		onsubmit: (e: SubmitEvent) => void;
		onclose: () => void;
		main: Snippet;
		side: Snippet;
	} = $props();

	const t = useT();
</script>

<form class="editor" bind:this={form} {onsubmit} style:--area={tintCss(areaColor)}>
	<button type="button" class="iconbtn" aria-label={t('Fechar')} onclick={onclose}><PropIcon name="close" /></button>
	<div class="cols">
		<div class="main">{@render main()}</div>
		<div class="side">{@render side()}</div>
	</div>
</form>

<style>
	.editor {
		position: relative;
		/* Cria um contexto de empilhamento (o container query abaixo também); mantém os popups acima das linhas seguintes. */
		z-index: 2;
		container-type: inline-size;
		margin: 0.35rem 0 0.6rem;
		background: var(--surface);
		border-radius: 0.6rem;
		box-shadow:
			inset 3px 0 0 var(--area, color-mix(in srgb, var(--muted) 45%, transparent)),
			0 1px 4px rgb(0 0 0 / 0.14);
	}
	.cols {
		display: flex;
		align-items: stretch;
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.9rem 1.1rem 1rem 1.2rem;
	}
	.side {
		width: 15.5rem;
		flex: none;
		display: flex;
		flex-direction: column;
		padding: 2.4rem 0.5rem 0.8rem;
		border-left: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
	}
	.iconbtn {
		all: unset;
		position: absolute;
		top: 0.45rem;
		right: 0.5rem;
		z-index: 1;
		cursor: pointer;
		display: grid;
		place-items: center;
		padding: 0.3rem;
		border-radius: 0.4rem;
		color: var(--muted);
	}
	.iconbtn:hover,
	.iconbtn:focus-visible {
		background: var(--surface-2);
		color: var(--text);
	}

	/* Elementos comuns ao conteúdo dos editores (item e projeto). */
	.editor :global(.head) {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	/* Checkbox de concluir do cabeçalho (item e projeto usam a mesma marcação visual). */
	.editor :global(.check) {
		flex: none;
		margin: 0;
		cursor: pointer;
	}
	.editor :global(.titlein) {
		flex: 1;
		min-width: 0;
		background: transparent;
		border: 0;
		border-radius: 0;
		padding: 0.2rem 0;
		font-size: 1.1rem;
		font-weight: 600;
	}
	.editor :global(.titlein:focus) {
		outline: none;
		box-shadow: 0 1px 0 var(--border);
	}
	.editor :global(.notes) {
		background: transparent;
		border: 0;
		border-radius: 0.4rem;
		padding: 0.3rem 0.4rem;
		margin-left: -0.4rem;
		resize: none;
		field-sizing: content;
		min-height: 3.4rem;
		line-height: 1.55;
		font-size: 0.95rem;
	}
	.editor :global(.notes:focus) {
		outline: none;
		background: color-mix(in srgb, var(--surface-2) 55%, transparent);
	}
	.editor :global(.cap) {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.editor :global(.actions) {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.2rem;
	}
	.editor :global(.error) {
		color: var(--danger);
		margin: 0;
		font-size: 0.85rem;
	}

	/* Controles dentro dos popups (o visual das listas fica em PropPopover). */
	.editor :global(.pad input:not([type='checkbox'])),
	.editor :global(.pad select) {
		font-size: 0.85rem;
		padding: 0.3rem 0.45rem;
		min-width: 0;
		box-sizing: border-box;
	}
	.editor :global(.pad input[type='date']),
	.editor :global(.pad input.datefield) {
		width: 100%;
	}
	.editor :global(.num) {
		width: 4.2rem;
	}
	.editor :global(.line) {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.35rem;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.editor :global(.line.wd) {
		gap: 0.25rem;
	}
	.editor :global(.day) {
		padding: 0.2rem 0.45rem;
		font-size: 0.8rem;
		border-radius: 0.3rem;
		border: 1px solid var(--border);
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.editor :global(.day.on) {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}

	/* Cartão estreito: as propriedades descem para uma fileira abaixo do conteúdo. */
	@container (max-width: 800px) {
		.cols {
			flex-direction: column;
		}
		.editor :global(.head) {
			padding-right: 1.8rem;
		}
		.main {
			padding-bottom: 0.6rem;
		}
		.side {
			width: auto;
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.15rem 0.3rem;
			padding: 0 0.9rem 0.9rem 1.1rem;
			border-left: 0;
		}
	}
</style>
