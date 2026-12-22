<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
	import FilterBar from '#lib/components/FilterBar.svelte';
	import type { FocusView, ItemGrouping } from '#lib/gtd/list-view.ts';
	import { postAction } from '#lib/client/actions.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import type { Project } from '#lib/gtd/projects.ts';
	import { daysUntilPurge } from '#lib/date-buckets.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';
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

	function dragProject(e: DragEvent, p: { id: number; dueAt: number | null; startsAt: number | null }) {
		draggingId = p.id;
		e.dataTransfer?.setData(PROJECT_DRAG_TYPE, String(p.id));
		// Datas do projeto arrastado: o drop na lista Algum dia da barra lateral
		// usa para o aviso de zeramento.
		e.dataTransfer?.setData('application/x-gtdone-project-dates', JSON.stringify({ d: p.dueAt, s: p.startsAt }));
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	const inactiveList = $derived(data.list === 'later' || data.list === 'someday');
	// Regra dos 2 minutos na Entrada: itens estimados em até 2 min pedem execução imediata.
	const twoMin = $derived(data.list === 'inbox' ? data.items.filter((i) => i.minutes != null && i.minutes <= 2) : []);
	const groupBy = $derived.by(() => {
		if (data.list === 'focus') return 'focus';
		if (data.list === 'waiting') return 'contact';
		if (data.list === 'scheduled') return 'schedule';
		// Entrada: idade da captura nas mesmas faixas do Diário (novo no topo).
		if (data.list === 'inbox') return 'created';
		// Diário: conclusões (ações e projetos) juntas por faixa de datas.
		if (data.list === 'logbook') return 'completed';
		// Lixeira: mesmas faixas, pelo carimbo da exclusão.
		if (data.list === 'trash') return 'trashed';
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

<!-- Aviso do tempo de reciclagem: o que está na lixeira e por quanto tempo;
     "Esvaziar" em danger à direita, como o Excluir das páginas de projeto/objetivo. -->
{#if data.list === 'trash'}
	<div class="trashhead">
		<p class="notice" class:calm={data.trashRetentionDays === 0}>
			<Icon name="trash" size={15} />
			{#if data.trashRetentionDays > 0}
				{t('Itens e projetos ficam na lixeira por {n} dias; depois a exclusão é definitiva. O prazo pode ser ajustado em Preferências › Dados.', { n: data.trashRetentionDays })}
			{:else}
				{t('A lixeira está configurada para guardar tudo: nada é excluído automaticamente (Preferências › Dados).')}
			{/if}
		</p>
		{#if data.items.length || data.groupedProjects.length}
			<button class="ghost danger" onclick={emptyTrash}>{t('Esvaziar lixeira')}</button>
		{/if}
	</div>
{/if}

{#if data.list === 'inbox' && data.items.length}
	<p class="process-row">
		<a class="process" href="/process"><Icon name="play" size={14} />{t('Processar')} ({data.items.length})</a>
	</p>
{/if}

{#if data.list === 'focus'}
	<div class="grouping" role="tablist" aria-label={t('O que exibir')} tabindex="-1" onkeydown={onMenuKeydown}>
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
	<div class="grouping" role="tablist" aria-label={t('Agrupar por')} tabindex="-1" onkeydown={onMenuKeydown}>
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

<FilterBar tags={data.tags} contacts={data.contacts} projects={data.projects} variant={data.list === 'inbox' ? 'created' : 'default'} />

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
					ondragstart={(e) => dragProject(e, p)}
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
				/>
			{/each}
		{/if}
	{/if}
{/snippet}

{#snippet reopenProject(p: Project)}
	<button class="ghost small" onclick={() => reopen(p.id)}>{t('Reabrir')}</button>
{/snippet}

<!-- Cartões de projeto na lixeira: dias restantes + Restaurar/Excluir definitivamente. -->
{#snippet trashProjectTrailing(p: Project)}
	{@const left = daysUntilPurge(p.completedAt ?? 0, data.trashRetentionDays, data.today)}
	{#if left != null && left <= 7}
		<span class="purge-warn">{left === 0 ? t('Sai na próxima limpeza') : t('Restam {n} dia(s)', { n: left })}</span>
	{/if}
	<button class="ghost small" onclick={() => restoreProject(p.id)}>{t('Restaurar')}</button>
	<button class="ghost small danger" onclick={() => purgeProject(p.id)}>{t('Excluir definitivamente')}</button>
{/snippet}

<!-- Linhas na lixeira: aviso quando a exclusão definitiva está próxima. -->
{#snippet purgeWarn(item: Item)}
	{@const left = daysUntilPurge(item.updatedAt, data.trashRetentionDays, data.today)}
	{#if left != null && left <= 7}
		<span class="purge-warn">{left === 0 ? t('Sai na próxima limpeza') : t('Restam {n} dia(s)', { n: left })}</span>
	{/if}
{/snippet}

<!-- No Diário e na Lixeira os projetos entram nos grupos de data, não em seção própria. -->
{#if !inactiveList && data.list !== 'next' && data.list !== 'logbook' && data.list !== 'trash'}{@render projectGroup()}{/if}

{#if error}<p class="error">{t.msg(error)}</p>{/if}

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
	weaveProjects={(data.list === 'someday' && (groupBy === 'area' || groupBy === 'somedayCategory')) ||
	data.list === 'logbook' ||
	data.list === 'trash'
		? data.groupedProjects
		: []}
	weaveTrailing={data.list === 'logbook' ? reopenProject : data.list === 'trash' ? trashProjectTrailing : undefined}
	rowTrailing={data.list === 'trash' ? purgeWarn : undefined}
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
		/* Respiro entre o atalho e a entrada rápida de captura logo abaixo. */
		margin: 0.5rem 0 1.1rem;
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
	/* Cabeçalho da lixeira: aviso de reciclagem + esvaziar em danger à direita. */
	.trashhead {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 0.6rem;
		margin: 0.6rem 0 0;
	}
	/* Aviso do tempo de reciclagem: danger quando há exclusão automática. */
	.notice {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex: 1 1 18rem;
		margin: 0;
		padding: 0.5rem 0.75rem;
		border: 1px solid color-mix(in srgb, var(--danger) 35%, var(--border));
		border-left: 3px solid var(--danger);
		border-radius: 0.5rem;
		background: color-mix(in srgb, var(--danger) 8%, var(--surface));
		color: var(--muted);
		font-size: 0.88rem;
	}
	.trashhead .danger {
		align-self: stretch;
	}
	.notice :global(svg) {
		flex: none;
		color: var(--danger);
	}
	/* Guardar tudo é uma escolha válida: aviso neutro, sem tom de alerta. */
	.notice.calm {
		border-color: var(--border);
		border-left-color: var(--muted);
		background: var(--surface-2);
	}
	.notice.calm :global(svg) {
		color: var(--muted);
	}
	/* Exclusão definitiva próxima: nos cartões e linhas da lixeira. */
	.purge-warn {
		font-size: 0.8rem;
		color: var(--danger);
		white-space: nowrap;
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
