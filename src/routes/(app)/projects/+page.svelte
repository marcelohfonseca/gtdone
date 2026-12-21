<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
	import type { PageProps } from './$types';
	import { useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const t = useT();
	let name = $state('');
	let query = $state('');
	let error = $state('');
	let draggingId = $state<number | null>(null);
	const PROJECT_DRAG_TYPE = 'application/x-gtdone-project';

	const SECTIONS = [
		['active', 'Ativos'],
		['later', 'Depois'],
		['scheduled', 'Agendados'],
		['someday', 'Algum dia'],
		['completed', 'Concluídos']
	] as const;

	// Concluídos podem se acumular: a seção mostra os primeiros e guarda o resto atrás de "Mostrar mais".
	const COMPLETED_LIMIT = 5;
	let completedOpen = $state(false);

	const needle = $derived(query.trim().toLocaleLowerCase());
	const sections = $derived(
		SECTIONS.map(([key, label]) => {
			const projects = needle
				? data[key].filter((p) => [p.name, p.desiredOutcome, p.nextAction ?? '', ...p.tags].join(' ').toLocaleLowerCase().includes(needle))
				: data[key];
			return {
				key,
				label,
				total: data[key].length,
				projects,
				shown: key === 'completed' && !completedOpen ? projects.slice(0, COMPLETED_LIMIT) : projects
			};
		})
	);
	const visible = $derived(sections.filter((s) => s.projects.length));
	const totalAll = $derived(sections.reduce((n, s) => n + s.total, 0));
	const stalled = $derived(data.active.filter((p) => p.stalled).length);
	const overdue = $derived(
		[...data.active, ...data.later, ...data.scheduled].filter((p) => p.dueAt != null && p.dueAt < data.today).length
	);
	const openActions = $derived(data.active.reduce((n, p) => n + p.openCount, 0));

	async function create(e: SubmitEvent) {
		e.preventDefault();
		error = (await postAction('createProject', { name })) ?? '';
		if (!error) name = '';
	}

	function dragProject(e: DragEvent, p: { id: number; dueAt: number | null; startsAt: number | null }) {
		draggingId = p.id;
		e.dataTransfer?.setData(PROJECT_DRAG_TYPE, String(p.id));
		// Datas do projeto arrastado: o drop na lista Algum dia da barra lateral
		// usa para o aviso de zeramento.
		e.dataTransfer?.setData('application/x-gtdone-project-dates', JSON.stringify({ d: p.dueAt, s: p.startsAt }));
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}
</script>

<svelte:head><title>{t('Projetos')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="project" size={24} />{t('Projetos')}</h1>
<p class="subtitle">{t('Resultados que exigem mais de uma ação. Projetos ativos sem próxima ação ficam destacados.')}</p>

<form class="add" onsubmit={create}>
	<input
		bind:value={name}
		placeholder={t('Novo projeto… (Enter para criar)')}
		aria-label={t('Novo projeto')}
		onkeydown={(e) => e.key === 'Escape' && ((name = ''), e.currentTarget.blur())}
		required
	/>
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

{#if totalAll > 0}
	<div class="toolbar">
		<div class="stats">
			<span class="stat"><strong>{data.active.length}</strong> {data.active.length === 1 ? t('ativo') : t('ativos')}</span>
			<span class="stat"><strong>{openActions}</strong> {openActions === 1 ? t('ação aberta') : t('ações abertas')}</span>
			{#if stalled}<span class="stat warn"><strong>{stalled}</strong> {t('sem próxima ação')}</span>{/if}
			{#if overdue}<span class="stat warn"><strong>{overdue}</strong> {overdue === 1 ? t('com prazo vencido') : t('com prazos vencidos')}</span>{/if}
		</div>
		<label class="within">
			<Icon name="search" size={15} />
			<input
				type="search"
				bind:value={query}
				placeholder={t('Filtrar projetos…')}
				aria-label={t('Filtrar projetos…')}
				onkeydown={(e) => e.key === 'Escape' && ((query = ''), e.currentTarget.blur())}
			/>
		</label>
	</div>
{/if}

{#each visible as s (s.key)}
	<h3 class="section">
		{t(s.label)}
		<span class="n">{needle ? `${s.projects.length}/${s.total}` : s.total}</span>
	</h3>
	{#each s.shown as p (p.id)}
		<ProjectRow
			project={p}
			today={data.today}
			areas={data.areas}
			tags={data.tags}
			coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
			draggable={s.key !== 'completed'}
			dragging={draggingId === p.id}
			ondragstart={(e) => dragProject(e, p)}
			ondragend={() => (draggingId = null)}
		/>
	{/each}
	{#if s.key === 'completed' && s.projects.length > s.shown.length}
		{#if completedOpen}
			<button class="ghost more" onclick={() => (completedOpen = false)}>{t('Mostrar menos')}</button>
		{:else}
			<button class="ghost more" onclick={() => (completedOpen = true)}>
				{t('Mostrar mais {n} projeto(s)', { n: s.projects.length - s.shown.length })}
			</button>
		{/if}
	{/if}
{:else}
	<div class="empty">
		<Icon name="project" size={28} />
		<p>{needle ? t('Nenhum projeto corresponde ao filtro.') : t('Nenhum projeto.')}</p>
	</div>
{/each}

<style>
	.subtitle {
		color: var(--muted);
	}
	.add input {
		width: 100%;
		box-sizing: border-box;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add input:focus {
		border-bottom-color: var(--accent);
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem 1rem;
		margin: 1rem 0 0.2rem;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.stat {
		font-size: 0.82rem;
		padding: 0.2rem 0.65rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.stat strong {
		color: var(--text);
	}
	.stat.warn,
	.stat.warn strong {
		color: var(--danger);
	}
	/* Busca no mesmo padrão da página do projeto: ícone, sublinhada, Esc limpa. */
	.within {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--muted);
	}
	.within input {
		width: 13rem;
		max-width: 45vw;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.2rem 0.15rem;
		font-size: 0.85rem;
	}
	.within input:focus {
		border-bottom-color: var(--accent);
		outline: none;
	}
	.within input::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}
	h3.section {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 1.4rem 0 0.55rem;
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.n {
		font-size: 0.75rem;
		padding: 0 0.45rem;
		border-radius: 1rem;
		background: var(--surface-2);
		letter-spacing: 0;
	}
	/* Mesma fileira "Mostrar mais/menos" das listas de ações. */
	.more {
		margin: 0.35rem 0 0.55rem;
		font-size: 0.85rem;
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
		padding: 2.5rem 1rem;
		color: var(--muted);
		text-align: center;
	}
	.error {
		color: var(--danger);
	}
</style>
