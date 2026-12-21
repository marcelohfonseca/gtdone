<script lang="ts">
	import { tick, type ComponentProps, type Snippet } from 'svelte';
	import PropIcon from './PropIcon.svelte';

	type IconName = ComponentProps<typeof PropIcon>['name'];
	let {
		id,
		icon,
		label,
		text = label,
		value = '',
		open,
		ontoggle,
		onescape,
		strong = false,
		extra = false,
		show = false,
		narrowOnly = false,
		disabled = false,
		children
	}: {
		id: string;
		icon?: IconName;
		label: string;
		text?: string;
		value?: string;
		open: boolean;
		ontoggle: () => void;
		onescape?: () => void;
		strong?: boolean;
		extra?: boolean;
		show?: boolean;
		narrowOnly?: boolean;
		disabled?: boolean;
		children?: Snippet;
	} = $props();

	const popId = $props.id();
	let anchor = $state<HTMLElement>();
	let pop = $state<HTMLElement>();
	let flipX = $state(false);
	let flipY = $state(false);
	let ready = $state(false);
	let maxH = $state(0);

	// Escolhe o lado com espaço: abre para baixo e alinhado à esquerda; vira se não couber na janela.
	function place() {
		if (!anchor || !pop) return;
		const a = anchor.getBoundingClientRect();
		const p = pop.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const vh = document.documentElement.clientHeight;
		const margin = 8;
		const below = vh - a.bottom - margin;
		const above = a.top - margin;
		// Prefere abrir para baixo e rolar a lista; só vira para cima se embaixo ficar apertado demais.
		const comfortable = Math.min(p.height, 240);
		flipY = below < comfortable && above > below;
		maxH = Math.max(140, Math.min(360, flipY ? above : below));
		flipX = a.left + p.width > vw - margin && a.right - p.width >= margin;
	}

	function focusFirst() {
		const el =
			pop?.querySelector<HTMLElement>('[data-autofocus]') ??
			pop?.querySelector<HTMLElement>('[aria-selected="true"]') ??
			pop?.querySelector<HTMLElement>('input:not([type="hidden"]), select, button');
		el?.focus();
	}

	$effect(() => {
		if (!open || !children || !pop) {
			ready = false;
			return;
		}
		void tick()
			.then(() => {
				place();
				ready = true;
				return tick();
			})
			.then(focusFirst);
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			onescape?.();
			return;
		}
		const target = e.target as HTMLElement;
		const isOption = target.getAttribute('role') === 'option';
		const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp';
		if (!vertical && !(isOption && (e.key === 'Home' || e.key === 'End'))) return;
		if (target.matches('select, input[type="date"], input[type="number"], input.datefield')) return;
		const items = [...(pop?.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled)') ?? [])];
		if (!items.length) return;
		e.preventDefault();
		const i = items.indexOf(target);
		let next: number;
		if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = items.length - 1;
		else if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length;
		else next = i <= 0 ? items.length - 1 : i - 1;
		items[next].focus();
	}
</script>

<div class="anchor" class:extra class:show class:narrow-only={narrowOnly} bind:this={anchor}>
	<button
		type="button"
		class="prop"
		class:strong
		class:set={!!value}
		class:open
		data-key={id}
		title={label}
		aria-label={strong ? `${label}: ${text}` : value ? `${label}: ${value}` : label}
		aria-haspopup={children ? 'dialog' : undefined}
		aria-expanded={open}
		aria-controls={open && children ? popId : undefined}
		{disabled}
		onclick={ontoggle}
	>
		{#if icon}<PropIcon name={icon} />{/if}
		<span class="lbl">{text}</span>
		{#if value}<span class="val">{value}</span>{/if}
	</button>
	{#if open && children}
		<div
			class="pop"
			class:ready
			class:flip-x={flipX}
			class:flip-y={flipY}
			style:--pop-max="{maxH || 352}px"
			id={popId}
			role="dialog"
			aria-label={label}
			tabindex="-1"
			bind:this={pop}
			{onkeydown}
		>
			{@render children()}
		</div>
	{/if}
</div>

<style>
	.anchor {
		position: relative;
	}
	.anchor.narrow-only {
		display: none;
	}
	.prop {
		all: unset;
		box-sizing: border-box;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.42rem 0.5rem;
		border-radius: 0.4rem;
		cursor: pointer;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.prop:hover:not(:disabled),
	.prop.open {
		background: var(--surface-2);
		color: var(--text);
	}
	.prop:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.prop:disabled {
		cursor: default;
		opacity: 0.7;
	}
	.prop.strong {
		color: var(--text);
		font-weight: 500;
	}
	.prop.strong > :global(svg),
	.prop.set > :global(svg) {
		color: var(--accent);
	}
	.lbl {
		flex: none;
	}
	.val {
		margin-left: auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text);
		font-size: 0.85rem;
	}

	/* Popup: na coluna lateral ocupa a largura da propriedade; abre por cima das linhas seguintes. */
	.pop {
		position: absolute;
		z-index: 30;
		top: calc(100% + 4px);
		left: 0;
		right: 0;
		display: flex;
		flex-direction: column;
		max-height: var(--pop-max);
		overflow: hidden;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		box-shadow: 0 10px 28px rgb(0 0 0 / 0.28);
		font-size: 0.9rem;
		color: var(--text);
		visibility: hidden;
	}
	.pop:focus {
		outline: none;
	}
	.pop.ready {
		visibility: visible;
		animation: pop-in 0.12s ease-out;
	}
	.pop.flip-y {
		top: auto;
		bottom: calc(100% + 4px);
	}
	@keyframes pop-in {
		from {
			opacity: 0;
			transform: scale(0.98);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop.ready {
			animation: none;
		}
	}

	/* Aparência comum do conteúdo dos popups (busca, seções, opções, formulário). */
	.pop :global(.phead) {
		flex: none;
		padding: 0.5rem 0.6rem;
		border-bottom: 1px solid var(--border);
	}
	.pop :global(.phead input) {
		width: 100%;
		box-sizing: border-box;
		background: transparent;
		border: 0;
		border-radius: 0;
		padding: 0.1rem 0.15rem;
		font-size: 0.9rem;
	}
	.pop :global(.phead input:focus) {
		outline: none;
	}
	.pop :global(.pbody) {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		padding: 0.3rem;
		display: flex;
		flex-direction: column;
		gap: 0.05rem;
	}
	.pop :global(.pbody.pad) {
		padding: 0.6rem 0.7rem;
		gap: 0.5rem;
	}
	.pop :global(.sec) {
		padding: 0.55rem 0.5rem 0.2rem;
		font-size: 0.75rem;
		color: var(--muted);
	}
	.pop :global(.sub) {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		padding: 0.1rem 0 0.3rem 1rem;
	}
	.pop :global(.opt) {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		padding: 0.38rem 0.5rem;
		border-radius: 0.35rem;
		cursor: pointer;
		font-size: 0.9rem;
		color: var(--text);
	}
	.pop :global(.opt:hover) {
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.pop :global(.opt:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.pop :global(.opt[aria-selected='true']) {
		font-weight: 600;
	}
	.pop :global(.opt.danger) {
		color: var(--danger);
	}
	.pop :global(.opt .chk) {
		margin-left: auto;
		color: var(--accent);
	}
	.pop :global(.opt .arrow) {
		margin-left: auto;
		color: var(--muted);
	}
	.pop :global(.dot) {
		flex: none;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--c, color-mix(in srgb, var(--muted) 65%, transparent));
	}
	.pop :global(.dot.sq) {
		border-radius: 2px;
	}
	.pop :global(.dot.ring) {
		background: transparent;
		border: 1.5px solid var(--c, color-mix(in srgb, var(--muted) 80%, transparent));
		box-sizing: border-box;
	}
	.pop :global(.empty) {
		margin: 0;
		padding: 0.6rem 0.5rem;
		color: var(--muted);
	}
	.pop :global(.quick) {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.pop :global(.chip-btn) {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		padding: 0.2rem 0.6rem;
		border-radius: 1rem;
		font-size: 0.8rem;
		border: 1px solid var(--border);
	}
	.pop :global(.chip-btn:hover) {
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.pop :global(.chip-btn:focus-visible) {
		outline: 2px solid var(--accent);
	}

	/* Cartão estreito: as propriedades viram uma fileira de chips e o popup abre sob o chip. */
	@container (max-width: 800px) {
		.anchor.extra:not(.show) {
			display: none;
		}
		.anchor.narrow-only {
			display: block;
		}
		.prop {
			width: auto;
			max-width: 14rem;
			padding: 0.3rem 0.6rem;
		}
		.prop.set .lbl {
			display: none;
		}
		.val {
			margin-left: 0;
			max-width: 11rem;
		}
		.narrow-only .prop {
			letter-spacing: 0.1em;
		}
		.pop {
			right: auto;
			width: max-content;
			min-width: 15rem;
			max-width: min(22rem, calc(100vw - 1.5rem));
		}
		.pop.flip-x {
			left: auto;
			right: 0;
		}
	}
</style>
