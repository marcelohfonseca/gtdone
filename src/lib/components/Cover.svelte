<script lang="ts">
	import { useT } from '#lib/prefs-context.ts';

	// Banda de capa com menu "…": atualizar (abre o seletor de arquivo e envia direto)
	// ou voltar para a capa padrão. Funciona em touch (sem depender de hover).
	type Props = { url: string; hasCover: boolean; onupload: (file: File) => void; onremove: () => void };
	let { url, hasCover, onupload, onremove }: Props = $props();
	const t = useT();
	let menu = $state(false);
	let wrap = $state<HTMLElement>();
	let fileInput = $state<HTMLInputElement>();

	function pick() {
		menu = false;
		fileInput?.click();
	}
</script>

<svelte:window onclick={(e) => { if (menu && wrap && !wrap.contains(e.target as Node)) menu = false; }} />

<div class="coverwrap" bind:this={wrap}>
	<div class="cover" style:background-image="url('{url}')" aria-hidden="true"></div>
	<button
		type="button"
		class="dots"
		aria-label={t('Opções da capa')}
		aria-haspopup="menu"
		aria-expanded={menu}
		onclick={() => (menu = !menu)}
	>
		…
	</button>
	{#if menu}
		<div class="menu" role="menu">
			<button type="button" role="menuitem" onclick={pick}>{t('Atualizar capa…')}</button>
			{#if hasCover}
				<button type="button" role="menuitem" onclick={() => { menu = false; onremove(); }}>{t('Capa padrão')}</button>
			{/if}
		</div>
	{/if}
	<input
		type="file"
		bind:this={fileInput}
		accept="image/jpeg,image/png,image/webp,image/gif"
		onchange={(e) => {
			menu = false;
			const f = e.currentTarget.files?.[0];
			if (f) onupload(f);
			e.currentTarget.value = '';
		}}
	/>
</div>

<style>
	.coverwrap {
		position: relative;
		margin: 0.5rem 0 0;
	}
	.cover {
		height: 9rem;
		background-color: var(--surface-2);
		background-size: cover;
		background-position: center;
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	.dots {
		position: absolute;
		top: 0.4rem;
		right: 0.4rem;
		z-index: 5;
		width: 1.7rem;
		height: 1.7rem;
		border: none;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.45);
		color: #fff;
		font-size: 1rem;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.dots:hover {
		background: rgb(0 0 0 / 0.65);
	}
	.menu {
		position: absolute;
		top: 2.3rem;
		right: 0.4rem;
		z-index: 20;
		min-width: 11rem;
		padding: 0.3rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 8px;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
		display: flex;
		flex-direction: column;
	}
	.menu button {
		all: unset;
		cursor: pointer;
		box-sizing: border-box;
		padding: 0.35rem 0.5rem;
		font-size: 0.9rem;
		color: var(--text);
		border-radius: 4px;
		text-align: left;
	}
	.menu button:hover {
		background: var(--surface-2);
	}
	input[type='file'] {
		display: none;
	}
</style>
