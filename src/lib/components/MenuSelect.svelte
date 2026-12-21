<script lang="ts" module>
	// Um popup por vez: quem abre fecha o anterior (como os popups dos editores).
	let closeOpen: (() => void) | null = null;
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { useT } from '#lib/prefs-context.ts';

	let {
		name,
		label,
		value,
		options,
		onpick
	}: {
		name: string;
		label: string;
		value: string;
		options: readonly (readonly [string, string])[];
		onpick?: (value: string) => void;
	} = $props();

	const t = useT();
	let open = $state(false);
	// Escolha local enquanto a gravação não completa; depois a prop assume.
	let chosen = $state<string | null>(null);
	const val = $derived(chosen ?? value);
	let wrap: HTMLDivElement | undefined = $state();
	let pop: HTMLDivElement | undefined = $state();
	let hidden: HTMLInputElement | undefined = $state();
	let trigger: HTMLButtonElement | undefined = $state();
	let flip = $state(false);
	let maxH = $state(0);
	let ready = $state(false);

	const currentLabel = $derived(t(options.find(([v]) => v === val)?.[1] ?? val));

	// Abre para baixo e rola; só vira para cima se embaixo não couber e cima for melhor.
	function place() {
		if (!wrap || !pop) return;
		const r = wrap.getBoundingClientRect();
		const below = innerHeight - r.bottom - 8;
		const above = r.top - 8;
		flip = pop.offsetHeight > below && above > below;
		maxH = Math.max(160, Math.min(360, flip ? above : below));
	}

	// Foca a opção atual ao abrir, como os popups dos editores; visível só depois de posicionado.
	$effect(() => {
		if (!open || !pop) {
			ready = false;
			return;
		}
		void tick().then(() => {
			place();
			ready = true;
			pop?.querySelector<HTMLElement>('[data-on]')?.focus();
		});
	});

	function showMenu() {
		closeOpen?.();
		closeOpen = close;
		open = true;
	}

	function close(focusBack = true) {
		if (closeOpen === close) closeOpen = null;
		open = false;
		if (focusBack) trigger?.focus();
	}

	function choose(v: string) {
		const changed = v !== val;
		chosen = v;
		// DOM na hora: o requestSubmit do onpick lê o input oculto antes do flush do Svelte.
		if (hidden) hidden.value = v;
		if (closeOpen === close) closeOpen = null;
		open = false;
		if (changed) onpick?.(v);
		else trigger?.focus();
	}

	// Setas/Home/End percorrem as opções; Esc devolve o foco ao gatilho.
	function onmenukey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			close();
			return;
		}
		const items = [...(pop?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
		if (!items.length) return;
		const i = items.indexOf(document.activeElement as HTMLElement);
		let next: number;
		if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length;
		else if (e.key === 'ArrowUp') next = i <= 0 ? items.length - 1 : i - 1;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = items.length - 1;
		else return;
		e.preventDefault();
		items[next].focus();
	}
</script>

<!-- Mesmo contrato dos menus do cabeçalho: clique fora e Esc fecham, ✓ marca a atual. -->
<svelte:window
	onclick={(e) => { if (open && wrap && !wrap.contains(e.target as Node)) close(false); }}
	onkeydown={(e) => { if (e.key === 'Escape' && open) close(); }}
/>
<div class="ms" bind:this={wrap}>
	<input type="hidden" {name} value={val} bind:this={hidden} />
	<button
		type="button"
		class="selbtn"
		aria-haspopup="menu"
		aria-expanded={open}
		bind:this={trigger}
		onclick={() => (open ? close(false) : showMenu())}
	>
		<span class="lbl">{currentLabel}</span>
		<Icon name="chevron-down" size={14} />
	</button>
	{#if open}
		<div
			class="menu"
			class:flip
			class:ready
			style:--menu-max="{maxH || 352}px"
			role="menu"
			aria-label={t(label)}
			tabindex="-1"
			bind:this={pop}
			onkeydown={onmenukey}
		>
			<span class="menu-title">{t(label)}</span>
			{#each options as [v, text] (v)}
				<button
					type="button"
					role="menuitem"
					class:on={val === v}
					data-on={val === v || undefined}
					onclick={() => choose(v)}
				>
					<span>{t(text)}</span>
					{#if val === v}<span class="chk" aria-hidden="true">✓</span>{/if}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.ms {
		position: relative;
	}
	/* Gatilho com a cara dos controles do app (borda/radius dos inputs, chevron do areabtn). */
	.selbtn {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		padding: 0.45rem 0.6rem;
		color: var(--text);
		cursor: pointer;
		font: inherit;
		text-align: left;
		width: 100%;
		box-sizing: border-box;
	}
	.selbtn:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.selbtn:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.selbtn .lbl {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.selbtn :global(svg) {
		flex: none;
		color: var(--muted);
	}
	/* Popup igual aos menus do cabeçalho ("Novo item", seletor de área, configurações). */
	.menu {
		position: absolute;
		left: 0;
		right: 0;
		top: calc(100% + 0.3rem);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		display: flex;
		flex-direction: column;
		z-index: 30;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
		padding: 0.25rem 0;
		max-height: var(--menu-max);
		overflow-y: auto;
		visibility: hidden;
	}
	.menu.ready {
		visibility: visible;
	}
	.menu.flip {
		top: auto;
		bottom: calc(100% + 0.3rem);
	}
	.menu-title {
		padding: 0.35rem 0.9rem;
		font-size: 0.8rem;
		color: var(--muted);
		font-style: italic;
	}
	.menu button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		background: none;
		border: none;
		color: var(--text);
		padding: 0.45rem 0.9rem;
		cursor: pointer;
		text-align: left;
		width: 100%;
		box-sizing: border-box;
		line-height: 1.4;
	}
	.menu button:hover {
		background: var(--surface-2);
	}
	.menu button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.menu .chk {
		color: var(--accent);
	}
</style>
