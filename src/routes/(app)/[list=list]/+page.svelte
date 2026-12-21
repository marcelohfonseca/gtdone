<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
	import FilterBar from '#lib/components/FilterBar.svelte';
	import type { FocusView, ItemGrouping } from '#lib/gtd/list-view.ts';
	import { postAction } from '#lib/client/actions.ts';
	import RapidEntry from '#lib/components/RapidEntry.svelte';
	import type { PageProps } from './$types';

	import { usePrefs, useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const prefs = usePrefs();
	const t = useT();

	let error = $state('');
	const GROUPINGS: [ItemGrouping, string][] = [
		['project', 'Projeto'],
		['context', 'Contexto'],
		['time', 'Tempo'],
		['energy', 'Energia']
	];
	const SOMEDAY_GROUPINGS: [ItemGrouping, string][] = [
		['project', 'Projeto'],
		['area', 'Área'],
		['somedayCategory', 'Categoria']
	];
	const FOCUS_MODES: [FocusView, string][] = [
		['both', 'Ambos'],
		['starred', 'Estrelado'],
		['overdue', 'Vencido'],
		['waiting', 'Aguardando']
	];

	function groupingHref(group: ItemGrouping) {
		const url = new URL(page.url.href);
		if (group === 'project') url.searchParams.delete('group');
		else url.searchParams.set('group', group);
		return `${url.pathname}${url.search}`;
	}

	function focusHref(view: FocusView) {
		const url = new URL(page.url.href);
		if (view === 'both') url.searchParams.delete('view');
		else url.searchParams.set('view', view);
		return `${url.pathname}${url.search}`;
	}

	async function reopen(id: number) {
		error = (await postAction('updateProject', { id, reopen: '1' })) ?? '';
	}

	async function restoreProject(id: number) {
		error = (await postAction('updateProject', { id, restore: '1' })) ?? '';
	}

	async function purgeProject(id: number) {
		if (!confirm(t('Excluir definitivamente? Isso não pode ser desfeito.'))) return;
		error = (await postAction('updateProject', { id, purge: '1' })) ?? '';
	}

	async function emptyTrash() {
		if (!confirm(t('Esvaziar a lixeira? Os itens serão excluídos definitivamente.'))) return;
		error = (await postAction('emptyTrash', {})) ?? '';
	}

	const PROJECT_DRAG_TYPE = 'application/x-gtdone-project';
	let draggingId = $state<number | null>(null);

	function dragProject(e: DragEvent, id: number) {
		draggingId = id;
		e.dataTransfer?.setData(PROJECT_DRAG_TYPE, String(id));
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	const inactiveList = $derived(data.list === 'later' || data.list === 'someday');
	// Regra dos 2 minutos na Entrada: itens estimados em até 2 min pedem execução imediata.
	const twoMin = $derived(data.list === 'inbox' ? data.items.filter((i) => i.minutes != null && i.minutes <= 2) : []);
	const groupBy = $derived.by(() => {
		if (data.list === 'focus') return 'focus';
		if (data.list === 'waiting') return 'contact';
		if (data.list === 'scheduled') return 'schedule';
		if (data.list === 'next' || data.list === 'later') return data.groupBy;
		if (data.list === 'someday') {
			const g = SOMEDAY_GROUPINGS.find(([key]) => key === data.groupBy);
			return g ? data.groupBy : 'project';
		}
		return 'none';
	});
</script>

<svelte:head><title>{t(data.meta.label)} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name={data.list} size={24} />{t(data.meta.label)}</h1>
<p class="subtitle">{t(data.meta.subtitle)}</p>

{#if data.list === 'inbox' && data.items.length}
	<p class="process-row">
		<a class="process" href="/process"><Icon name="play" size={14} />{t('Processar')} ({data.items.length})</a>
	</p>
{/if}

{#if data.list === 'focus'}
	<div class="grouping" role="tablist" aria-label={t('O que exibir')}>
		{#each FOCUS_MODES as [view, label] (view)}
			<a
				role="tab"
				aria-selected={data.focusView === view}
				class:on={data.focusView === view}
				href={focusHref(view)}
				data-sveltekit-noscroll
				data-sveltekit-preload-data="hover">{t(label)}</a
			>
		{/each}
	</div>
{/if}

{#if data.list === 'next' || data.list === 'later' || data.list === 'someday'}
	<div class="grouping" role="tablist" aria-label={t('Agrupar por')}>
		{#each (data.list === 'someday' ? SOMEDAY_GROUPINGS : GROUPINGS) as [group, label] (group)}
			<a
				role="tab"
				aria-selected={data.groupBy === group}
				class:on={data.groupBy === group}
				href={groupingHref(group)}
				data-sveltekit-noscroll
				data-sveltekit-preload-data="hover">{t(label)}</a
			>
		{/each}
	</div>
{/if}

{#if data.defaultState && prefs().rapidEntry === 'show'}
	<RapidEntry listState={data.defaultState} starred={data.list === 'focus'} />
{/if}

<FilterBar tags={data.tags} contacts={data.contacts} projects={data.projects} />

{#snippet projectGroup()}
	{#if data.groupedProjects.length}
		<h3 class="group">{inactiveList ? t('Projetos (inativos)') : t('Projetos')}</h3>
		{#if inactiveList}
			{#each data.groupedProjects as p (p.id)}
				<ProjectRow
					project={p}
					today={data.today}
					areas={data.areas}
					tags={data.tags}
					coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
					draggable
					dragging={draggingId === p.id}
					ondragstart={(e) => dragProject(e, p.id)}
					ondragend={() => (draggingId = null)}
				/>
			{/each}
		{:else}
			{#each data.groupedProjects as p (p.id)}
				<ProjectRow
					project={p}
					today={data.today}
					areas={data.areas}
					tags={data.tags}
					coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
				>
					{#snippet trailing()}
						{#if data.list === 'logbook'}
							<button class="ghost small" onclick={() => reopen(p.id)}>{t('Reabrir')}</button>
						{/if}
						{#if data.list === 'trash'}
							<button class="ghost small" onclick={() => restoreProject(p.id)}>{t('Restaurar')}</button>
							<button class="ghost small danger" onclick={() => purgeProject(p.id)}>{t('Excluir definitivamente')}</button>
						{/if}
					{/snippet}
				</ProjectRow>
			{/each}
		{/if}
	{/if}
{/snippet}

{#if !inactiveList && data.list !== 'next'}{@render projectGroup()}{/if}

{#if error}<p class="error">{t.msg(error)}</p>{/if}
{#if data.list === 'trash' && (data.items.length || data.groupedProjects.length)}
	<button class="ghost" onclick={emptyTrash}>{t('Esvaziar lixeira')}</button>
{/if}

{#if data.list === 'inbox' && data.items.length}
	{#if twoMin.length}
		<p class="tip two-min">
			<Icon name="play" size={14} />
			{t('{n} ação(ões) de 2 min — faça agora e marque ✓', { n: twoMin.length })}
		</p>
	{:else}
		<p class="tip">{t('Dica: se leva menos de 2 minutos, faça agora; senão mova para a lista certa.')}</p>
	{/if}
{/if}

<ItemList
	items={data.items}
	today={data.today}
	projects={data.projects}
	areas={data.areas}
	contacts={data.contacts}
	tags={data.tags}
	somedayCategories={data.somedayCategories}
	weaveProjects={data.list === 'someday' && (groupBy === 'area' || groupBy === 'somedayCategory') ? data.groupedProjects : []}
	showArea={data.filter.area == null}
	{groupBy}
	limitPerGroup={groupBy === 'none' ? 0 : Number(prefs().listGroupLimit)}
	searchWithin={t('Buscar em {name}…', { name: t(data.meta.label) })}
	emptyText={data.meta.empty}
/>

{#if inactiveList && !(data.list === 'someday' && (groupBy === 'area' || groupBy === 'somedayCategory'))}{@render projectGroup()}{/if}

<style>
	.subtitle {
		color: var(--muted);
		font-size: 0.9rem;
	}
	/* Atalho para o modo de esclarecimento guiado da Entrada. */
	.process-row {
		margin: 0.5rem 0 0;
	}
	.process {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.3rem 0.8rem;
		border: 1px solid var(--accent);
		border-radius: 999px;
		text-decoration: none;
		color: var(--accent);
		font-size: 0.88rem;
	}
	.process:hover {
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}
	.grouping {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.9rem 0 1rem;
	}
	.grouping a {
		padding: 0.4rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		color: var(--text);
		text-decoration: none;
		font-size: 0.92rem;
	}
	.grouping a.on {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.tip {
		background: var(--surface-2);
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		font-size: 0.85rem;
	}
	/* Convite da regra dos 2 minutos: discreto, mas em destaque. */
	.two-min {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--accent);
	}
	.error {
		color: var(--danger);
	}
	/* Ação destrutiva: destaque como o "Excluir" da página de objetivo. */
	.danger {
		color: var(--danger);
		border-color: color-mix(in srgb, var(--danger) 40%, var(--border));
	}
	.danger:hover {
		background: color-mix(in srgb, var(--danger) 10%, transparent);
	}
	.group {
		font-size: 0.85rem;
		line-height: 1.35;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--muted);
		margin: 1.5rem 0 0.5rem;
	}
	/* Botões do trailing dos cartões (Reabrir/Restaurar/Excluir definitivamente). */
	.small {
		padding: 0.25rem 0.65rem;
		font-size: 0.85rem;
	}
</style>
