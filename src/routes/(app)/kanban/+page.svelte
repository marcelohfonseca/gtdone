<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import MenuSelect from '#lib/components/MenuSelect.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { useT } from '#lib/prefs-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	let name = $state('');
	let groupBy = $state('state');
	let projectId = $state('');
	let error = $state('');

	// Filtros e busca local no cliente: os quadros já vêm todos no load.
	let query = $state('');
	let fGroup = $state('');
	let fProject = $state('');
	let open = $state(false);
	let fltRoot = $state<HTMLElement>();
	let fltTrigger = $state<HTMLButtonElement>();
	let fltPanel = $state<HTMLElement>();

	const GROUPINGS = [
		['state', 'Estado (lista GTD)'],
		['project', 'Projeto'],
		['area', 'Área'],
		['custom', 'Colunas personalizadas']
	] as const;
	const GROUPING_LABEL: Record<string, string> = Object.fromEntries(GROUPINGS);
	const PROJECT_OPTIONS = $derived<[string, string][]>([
		['', 'Todos os projetos'],
		...data.projects.map((p): [string, string] => [String(p.id), p.name])
	]);

	const needle = $derived(query.trim().toLocaleLowerCase());
	const projectName = (id: string) => data.projects.find((p) => String(p.id) === id)?.name ?? '?';
	const chips = $derived(
		[
			fGroup && ['group', t(GROUPING_LABEL[fGroup] ?? fGroup)],
			fProject && ['project', `${t('Projeto')}: ${projectName(fProject)}`]
		].filter(Boolean) as [string, string][]
	);
	const filtered = $derived(
		data.boards.filter(
			(b) =>
				(!fGroup || b.groupBy === fGroup) &&
				(!fProject || String(b.projectId ?? '') === fProject) &&
				(!needle || b.name.toLocaleLowerCase().includes(needle))
		)
	);

	const projectOf = (id: number | null) => data.projects.find((p) => p.id === id);

	async function create(e: SubmitEvent) {
		e.preventDefault();
		const err = await postAction('createBoard', { name, groupBy, projectId });
		error = err ?? '';
		// Mesma regra das outras criações: o campo limpa só quando o quadro foi criado.
		if (!err) name = '';
	}

	function clearFilter(key: string) {
		if (key === 'group') fGroup = '';
		else fProject = '';
	}
	function clearAll() {
		fGroup = '';
		fProject = '';
	}

	// Painel de filtros no padrão do FilterBar: não empurra a lista, Esc/clique
	// fora fecham, foco volta ao gatilho.
	function closeFilters(restoreFocus = false) {
		open = false;
		if (restoreFocus) fltTrigger?.focus();
	}
	function onwindowkeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			e.preventDefault();
			closeFilters(true);
		}
	}
	function onwindowpointerdown(e: PointerEvent) {
		if (open && fltRoot && !fltRoot.contains(e.target as Node)) closeFilters();
	}
	$effect(() => {
		if (open) fltPanel?.querySelector<HTMLElement>('select')?.focus();
	});
</script>

<svelte:window onkeydown={onwindowkeydown} onpointerdown={onwindowpointerdown} />

<svelte:head><title>Kanban · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="kanban" size={24} />Kanban</h1>
<p class="subtitle">{t('Quadros com as suas ações. Crie várias visões, cada uma com seu agrupamento, colunas e filtro de projeto.')}</p>

<form class="add" onsubmit={create}>
	<input
		bind:value={name}
		placeholder={t('Novo quadro… (Enter para criar)')}
		aria-label={t('Novo quadro')}
		onkeydown={(e) => e.key === 'Escape' && ((name = ''), e.currentTarget.blur())}
		required
	/>
	<MenuSelect name="groupBy" label="Agrupar por" value={groupBy} options={GROUPINGS} onpick={(v) => (groupBy = v)} />
	<MenuSelect name="projectId" label="Apenas o projeto" value={projectId} options={PROJECT_OPTIONS} onpick={(v) => (projectId = v)} />
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

{#if data.boards.length}
	<div class="filters">
		<div class="anchor" bind:this={fltRoot}>
			<button
				type="button"
				class="trigger"
				class:active={chips.length > 0}
				class:open
				bind:this={fltTrigger}
				aria-expanded={open}
				onclick={() => (open ? closeFilters() : (open = true))}
			>
				<Icon name="sliders" size={16} />
				<span>{t('Filtros')}</span>
				{#if chips.length}<span class="count">{chips.length}</span>{/if}
				<Icon name="chevron-down" size={14} />
			</button>
			{#if open}
				<div class="panel" bind:this={fltPanel} role="group" aria-label={t('Filtros')}>
					<div class="grid">
						<label>
							{t('Agrupamento')}
							<select value={fGroup} onchange={(e) => (fGroup = e.currentTarget.value)}>
								<option value="">{t('Qualquer')}</option>
								{#each GROUPINGS as [v, l] (v)}<option value={v}>{t(l)}</option>{/each}
							</select>
						</label>
						<label>
							{t('Projeto')}
							<select value={fProject} onchange={(e) => (fProject = e.currentTarget.value)}>
								<option value="">{t('Todos')}</option>
								{#each data.projects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
							</select>
						</label>
					</div>
				</div>
			{/if}
		</div>
		{#each chips as [key, label] (key)}
			<button type="button" class="chip" onclick={() => clearFilter(key)} aria-label={t('Remover filtro {label}', { label })}>
				{label}<Icon name="close" size={12} />
			</button>
		{/each}
		{#if chips.length > 1}
			<button type="button" class="link" onclick={clearAll}>{t('Limpar')}</button>
		{/if}
		<label class="within">
			<Icon name="search" size={15} />
			<input
				type="search"
				bind:value={query}
				placeholder={t('Buscar quadros…')}
				aria-label={t('Buscar quadros…')}
				onkeydown={(e) => e.key === 'Escape' && ((query = ''), e.currentTarget.blur())}
			/>
		</label>
	</div>
{/if}

<ul class="boards">
	{#each filtered as b (b.id)}
		<li>
			<a class="bcard" href={`/kanban/${b.id}`}>
				<span class="tile"><Icon name="kanban" size={20} /></span>
				<span class="main">
					<span class="name">{b.name}</span>
					<span class="meta">
						{t('Agrupado por {label}', { label: t(GROUPING_LABEL[b.groupBy] ?? b.groupBy) })}
						{#if b.projectId != null && projectOf(b.projectId)}
							<span class="dot" aria-hidden="true"></span>{t('Apenas {name}', { name: projectOf(b.projectId)!.name })}
						{/if}
					</span>
				</span>
				<Icon name="chevron-right" size={16} />
			</a>
		</li>
	{:else}
		<li class="empty">
			<Icon name="kanban" size={28} />
			<p>{needle || fGroup || fProject ? t('Nenhum quadro corresponde ao filtro.') : t('Nenhum quadro.')}</p>
		</li>
	{/each}
</ul>

<style>
	.subtitle {
		color: var(--muted);
	}

	/* Criação numa linha só, no molde do RapidEntry de Agendadas: tudo
	   sublinhado, Enter cria, seletores no mesmo idioma visual. */
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin-bottom: 1.25rem;
	}
	.add input {
		flex: 1;
		min-width: 10rem;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add input:focus {
		border-bottom-color: var(--accent);
	}
	.add :global(.ms) {
		width: auto;
	}
	.add :global(.selbtn) {
		width: auto;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add :global(.selbtn:hover) {
		border-bottom-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.error {
		color: var(--danger);
	}

	/* Barra de filtros e busca na linguagem do FilterBar/projects. */
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0.75rem 0 1rem;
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
	.trigger :global(svg:last-child) {
		transition: transform 0.12s ease;
	}
	.trigger.open :global(svg:last-child) {
		transform: rotate(180deg);
	}
	.trigger:focus-visible,
	.chip:focus-visible,
	.link:focus-visible {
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
		.panel,
		.trigger :global(svg:last-child) {
			animation: none;
			transition: none;
		}
	}
	.panel .grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
	}
	.panel label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.panel select {
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.3rem 0.45rem;
		font-size: 0.85rem;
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
	/* Busca local em pílula, o mesmo padrão das listas (ItemList). */
	.within {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin-left: auto;
		height: calc(2rem + 6px);
		box-sizing: border-box;
		padding: 0 0.15rem 0 0.7rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--muted);
	}
	.within:focus-within {
		border-color: var(--accent);
	}
	.within input {
		width: 12rem;
		max-width: 45vw;
		border: none;
		background: transparent;
		padding: 0.2rem 0;
		font-size: 0.85rem;
		color: var(--text);
	}
	.within input:focus {
		outline: none;
	}
	.within input::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}

	/* Cartões de quadro na linguagem de ProjectRow/GoalRow: tile, nome, fatos, seta. */
	.boards {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.bcard {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.65rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		color: var(--text);
		text-decoration: none;
		transition: border-color 0.12s ease;
	}
	.bcard:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.tile {
		flex: none;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--muted) 16%, var(--surface-2));
		color: var(--muted);
		transition: color 0.12s ease;
	}
	.bcard:hover .tile {
		color: var(--text);
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.dot {
		flex: none;
		width: 3px;
		height: 3px;
		border-radius: 50%;
		background: var(--muted);
	}
	.bcard > :global(svg:last-child) {
		color: var(--muted);
	}

	/* Estado vazio no padrão de projects/goals/tags: ícone grande + frase. */
	li.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
		padding: 2.5rem 1rem;
		color: var(--muted);
		text-align: center;
	}
</style>
