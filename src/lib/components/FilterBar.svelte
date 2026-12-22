<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import DateField from '#lib/components/DateField.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { TIME_FILTER_OPTIONS, ENERGY_LABEL } from '#lib/format.ts';
	import { useT } from '#lib/prefs-context.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';

	type Named = { id: number; name: string };
	let {
		tags,
		contacts,
		projects,
		variant = 'default'
	}: {
		tags: Named[];
		contacts: Named[];
		projects: Named[];
		/** 'created': só o intervalo de criação (Entrada). */
		variant?: 'default' | 'created';
	} = $props();

	const t = useT();
	const DUE_LABEL = { overdue: 'Atrasadas', week: 'Esta semana' } as const;
	const params = $derived(page.url.searchParams);
	const panelId = $props.id();

	let open = $state(false);
	let root = $state<HTMLElement>();
	let trigger = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();

	const ENERGY_OPTIONS: [string, string][] = [
		['', 'Qualquer'],
		...Object.entries(ENERGY_LABEL).map(([v, l]) => [v, l] as [string, string])
	];
	const DUE_OPTIONS: [string, string][] = [
		['', 'Qualquer'],
		['overdue', 'Atrasadas'],
		['week', 'Esta semana']
	];
	const SORT_OPTIONS: [string, string][] = [
		['', 'Manual'],
		['due', 'Por prazo']
	];

	function set(key: string, value: string) {
		const next = new URL(page.url.href);
		if (value) next.searchParams.set(key, value);
		else next.searchParams.delete(key);
		void goto(next, { replace: true, reset: false });
	}

	function nameOf(list: Named[], id: string | null) {
		return list.find((x) => String(x.id) === id)?.name ?? '?';
	}

	function timeLabel(value: string) {
		return TIME_FILTER_OPTIONS.find((o) => o.value === Number(value))?.label ?? `${value} min`;
	}

	// Fallback para query params forjados: sem rótulo conhecido, o chip nem aparece.
	function chipOf(o: Record<string, string>, v: string | null, prefix = '') {
		const label = v != null && o[v] ? t(o[v]) : '';
		return label ? `${prefix}${label}` : '';
	}
	const energyChip = $derived(chipOf(ENERGY_LABEL, params.get('energy'), `${t('Energia')}: `));
	const dueChip = $derived(chipOf(DUE_LABEL, params.get('due')));
	const chips = $derived(
		[
			energyChip && ['energy', energyChip],
			params.get('time') && ['time', t('Até {n}', { n: t(timeLabel(params.get('time') ?? '')) })],
			params.get('contact') && ['contact', `${t('Contato')}: ${nameOf(contacts, params.get('contact'))}`],
			params.get('project') && ['project', `${t('Projeto')}: ${nameOf(projects, params.get('project'))}`],
			params.get('tag') && ['tag', params.get('tag') === 'none' ? t('Sem tags') : `#${nameOf(tags, params.get('tag'))}`],
			dueChip && ['due', dueChip],
			params.get('from') && ['from', `${t('Início de')} ${params.get('from')}`],
			params.get('to') && ['to', `${t('Início até')} ${params.get('to')}`],
			params.get('created_from') && ['created_from', `${t('Criado de')} ${params.get('created_from')}`],
			params.get('created_to') && ['created_to', `${t('Criado até')} ${params.get('created_to')}`],
			params.get('sort') && ['sort', t('Ordem: prazo')]
		].filter(Boolean) as [string, string][]
	);

	function clearAll() {
		const next = new URL(page.url.href);
		for (const [k] of chips) next.searchParams.delete(k);
		void goto(next, { replace: true, reset: false });
	}

	function close(restoreFocus = false) {
		open = false;
		if (restoreFocus) trigger?.focus();
	}

	function onwindowkeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			e.preventDefault();
			close(true);
		}
	}

	function onwindowpointerdown(e: PointerEvent) {
		if (open && root && !root.contains(e.target as Node)) close();
	}

	$effect(() => {
		if (open) panel?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"], select, input')?.focus();
	});
</script>

<svelte:window onkeydown={onwindowkeydown} onpointerdown={onwindowpointerdown} />

{#snippet segmented(key: string, label: string, options: [string, string][])}
	{@const current = params.get(key) ?? ''}
	<div class="field inline">
		<span class="lbl" id="{panelId}-{key}">{label}</span>
		<div class="seg" role="radiogroup" aria-labelledby="{panelId}-{key}" tabindex="-1" onkeydown={onMenuKeydown}>
			{#each options as [value, text] (value)}
				<button
					type="button"
					role="radio"
					aria-checked={current === value}
					class:on={current === value}
					onclick={() => set(key, value)}>{t(text)}</button
				>
			{/each}
		</div>
	</div>
{/snippet}

<div class="filters" bind:this={root}>
	<div class="anchor">
		<button
			type="button"
			class="trigger"
			class:active={chips.length > 0}
			class:open
			bind:this={trigger}
			aria-expanded={open}
			aria-controls={open ? panelId : undefined}
			onclick={() => (open = !open)}
		>
			<Icon name="sliders" size={16} />
			<span>{t('Filtros')}</span>
			{#if chips.length}<span class="count">{chips.length}</span>{/if}
			<Icon name="chevron-down" size={14} />
		</button>
		{#if open}
			<div class="panel" id={panelId} role="group" aria-label={t('Filtros')} bind:this={panel}>
				{#if variant === 'created'}
					<!-- Entrada: a captura é um fluxo — só o intervalo de criação faz sentido. -->
					<div class="grid">
						<label>{t('Criado de')}
							<DateField value={params.get('created_from') ?? ''} label={t('Criado de')} oncommit={(v) => set('created_from', v)} />
						</label>
						<label>{t('Criado até')}
							<DateField value={params.get('created_to') ?? ''} label={t('Criado até')} oncommit={(v) => set('created_to', v)} />
						</label>
					</div>
				{:else}
					{@render segmented('energy', t('Energia'), ENERGY_OPTIONS)}
					{@render segmented('due', t('Prazo'), DUE_OPTIONS)}
					{@render segmented('sort', t('Ordenar'), SORT_OPTIONS)}
					<div class="grid">
						<label>{t('Tempo disponível')}
							<select value={params.get('time') ?? ''} onchange={(e) => set('time', e.currentTarget.value)}>
								<option value="">{t('Qualquer')}</option>
								{#each TIME_FILTER_OPTIONS as o (o.value)}<option value={o.value}>{t('Até {n}', { n: t(o.label) })}</option>{/each}
							</select>
						</label>
						<label>{t('Tag')}
							<select value={params.get('tag') ?? ''} onchange={(e) => set('tag', e.currentTarget.value)}>
								<option value="">{t('Todas')}</option>
								<option value="none">{t('Sem tags')}</option>
								{#each tags as tg (tg.id)}<option value={String(tg.id)}>#{tg.name}</option>{/each}
							</select>
						</label>
						<label>{t('Contato')}
							<select value={params.get('contact') ?? ''} onchange={(e) => set('contact', e.currentTarget.value)}>
								<option value="">{t('Todos')}</option>
								{#each contacts as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
							</select>
						</label>
						<label>{t('Projeto')}
							<select value={params.get('project') ?? ''} onchange={(e) => set('project', e.currentTarget.value)}>
								<option value="">{t('Todos')}</option>
								{#each projects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
							</select>
						</label>
						<label>{t('Início de')}
							<DateField value={params.get('from') ?? ''} label={t('Início de')} oncommit={(v) => set('from', v)} />
						</label>
						<label>{t('Início até')}
							<DateField value={params.get('to') ?? ''} label={t('Início até')} oncommit={(v) => set('to', v)} />
						</label>
					</div>
				{/if}
				{#if chips.length}
					<div class="foot">
						<button type="button" class="link" onclick={clearAll}>{t('Limpar')}</button>
					</div>
				{/if}
			</div>
		{/if}
	</div>
	{#each chips as [key, label] (key)}
		<button type="button" class="chip" onclick={() => set(key, '')} aria-label={t('Remover filtro {label}', { label })}>
			{label}<Icon name="close" size={12} />
		</button>
	{/each}
	{#if chips.length > 1}
		<button type="button" class="link" onclick={clearAll}>{t('Limpar')}</button>
	{/if}
</div>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0.75rem 0;
		font-size: 0.85rem;
	}
	.anchor {
		position: relative;
	}
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.3rem 0.6rem;
		background: none;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		color: var(--muted);
		font-size: inherit;
		cursor: pointer;
	}
	.trigger:hover,
	.trigger.open {
		background: var(--surface-2);
		color: var(--text);
	}
	.trigger.active {
		color: var(--text);
	}
	.trigger.active > :global(svg:first-child) {
		color: var(--accent);
	}
	.trigger:focus-visible,
	.chip:focus-visible,
	.link:focus-visible,
	.seg button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.count {
		min-width: 1.15rem;
		padding: 0 0.3rem;
		border-radius: 1rem;
		background: var(--accent);
		color: var(--on-accent);
		font-size: 0.72rem;
		line-height: 1.15rem;
		text-align: center;
	}

	.panel {
		position: absolute;
		z-index: 30;
		top: calc(100% + 4px);
		left: 0;
		box-sizing: border-box;
		width: min(24rem, calc(100vw - 2rem));
		max-height: min(32rem, 70vh);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding: 0.8rem;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		box-shadow: 0 10px 28px rgb(0 0 0 / 0.28);
		color: var(--text);
		animation: panel-in 0.12s ease-out;
	}
	@keyframes panel-in {
		from {
			opacity: 0;
			transform: translateY(-2px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			animation: none;
		}
	}
	.field.inline {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
		align-items: center;
		gap: 0.5rem;
	}
	.lbl,
	label {
		font-size: 0.78rem;
		color: var(--muted);
	}
	.seg {
		display: flex;
		padding: 2px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.45rem;
	}
	.seg button {
		flex: 1 1 0;
		padding: 0.2rem 0.4rem;
		background: none;
		border: 0;
		border-radius: 0.3rem;
		color: var(--text);
		font-size: 0.82rem;
		cursor: pointer;
		white-space: nowrap;
	}
	.seg button:hover:not(.on) {
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.seg button.on {
		background: var(--accent);
		color: var(--on-accent);
	}
	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}
	label select,
	label :global(input.datefield) {
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.3rem 0.45rem;
		font-size: 0.85rem;
	}
	.foot {
		display: flex;
		justify-content: flex-end;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		max-width: 16rem;
		padding: 0.2rem 0.4rem 0.2rem 0.65rem;
		background: color-mix(in srgb, var(--accent) 16%, transparent);
		color: var(--text);
		border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
		border-radius: 1rem;
		font-size: 0.8rem;
		cursor: pointer;
	}
	.chip:hover {
		background: color-mix(in srgb, var(--accent) 26%, transparent);
	}
	.link {
		background: none;
		border: 0;
		padding: 0.2rem 0.3rem;
		color: var(--muted);
		font-size: 0.8rem;
		text-decoration: underline;
		cursor: pointer;
	}
	.link:hover {
		color: var(--text);
	}

	@media (max-width: 420px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
