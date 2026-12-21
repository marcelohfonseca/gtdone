<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
	import GoalRow from '#lib/components/GoalRow.svelte';
	import type { IconName } from '#lib/icons.ts';
	import { useT } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();

	const META = {
		areas: { prefix: '!', label: 'Área', icon: 'area' },
		contacts: { prefix: '@', label: 'Pessoa', icon: 'user' },
		tags: { prefix: '#', label: 'Contexto', icon: 'tag' }
	} as const satisfies Record<string, { prefix: string; label: string; icon: IconName }>;

	const meta = $derived(META[data.kind]);
	const s = $derived(data.stats);
	const empty = $derived(!data.items.length && !data.tagProjects.length && !data.tagGoals.length);
</script>

<svelte:head><title>{meta.prefix}{s.name} · GTDone</title></svelte:head>

<a class="back" href="/tags"><Icon name="arrow-left" size={14} />{t('Tags')}</a>

<header class="head" style:--tint={tintCss(s.color) ?? undefined}>
	<span class="tile" aria-hidden="true"><Icon name={meta.icon} size={24} /></span>
	<div class="titles">
		<h1>{meta.prefix}{s.name}</h1>
		<p class="kind">{t(meta.label)}</p>
	</div>
	<a class="ghost manage" href={`/manage/${data.kind}`}>{t('Gerenciar')}</a>
</header>

<div class="stats">
	<span class="stat"><strong>{s.openCount}</strong> {s.openCount === 1 ? t('ação aberta') : t('ações abertas')}</span>
	{#if s.overdueCount}<span class="stat warn"><strong>{s.overdueCount}</strong> {s.overdueCount === 1 ? t('atrasada') : t('atrasadas')}</span>{/if}
	{#if s.projectCount}<span class="stat"><strong>{s.projectCount}</strong> {s.projectCount === 1 ? t('projeto') : t('projetos')}</span>{/if}
	{#if s.goalCount}<span class="stat"><strong>{s.goalCount}</strong> {s.goalCount === 1 ? t('objetivo') : t('objetivos')}</span>{/if}
	<span class="stat"><strong>{s.doneCount}</strong> {s.doneCount === 1 ? t('concluída') : t('concluídas')}</span>
</div>

{#if data.tagGoals.length}
	<h3 class="section"><Icon name="goal" size={15} />{t('Objetivos')}<span class="n">{data.tagGoals.length}</span></h3>
	{#each data.tagGoals as g (g.id)}
		<GoalRow goal={g} today={data.today} areas={data.areas} coverUrl={g.cover ? `/api/cover/${g.id}?kind=goal&v=${g.cover}` : null} />
	{/each}
{/if}

{#if data.tagProjects.length}
	<h3 class="section"><Icon name="project" size={15} />{t('Projetos')}<span class="n">{data.tagProjects.length}</span></h3>
	{#each data.tagProjects as p (p.id)}
		<ProjectRow project={p} today={data.today} areas={data.areas} tags={data.tags} coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null} />
	{/each}
{/if}

{#if data.items.length || !data.tagProjects.length}
	<h3 class="section"><Icon name="checklist" size={15} />{t('Ações')}<span class="n">{data.items.length}</span></h3>
	<ItemList
		items={data.items}
		today={data.today}
		projects={data.projects}
		areas={data.areas}
		contacts={data.contacts}
		tags={data.tags}
		showArea={data.kind !== 'areas'}
		emptyText={empty ? t('Nada ligado a este cadastro ainda.') : t('Nenhuma ação aberta.')}
		groupBy="state"
		limitPerGroup={10}
		searchWithin={t('Buscar em {name}…', { name: `${meta.prefix}${s.name}` })}
	/>
{/if}

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.85rem;
		color: var(--muted);
		text-decoration: none;
	}
	.back:hover {
		color: var(--text);
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		margin: 0.6rem 0 0.8rem;
		padding: 1rem 1.1rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		box-shadow: inset 3px 0 0 var(--tint, color-mix(in srgb, var(--muted) 45%, transparent));
	}
	.tile {
		flex: none;
		width: 3rem;
		height: 3rem;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--tint, var(--muted)) 18%, var(--surface-2));
		color: var(--tint, var(--muted));
	}
	.titles {
		flex: 1;
		min-width: 0;
	}
	.titles h1 {
		margin: 0;
		font-size: 1.45rem;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.kind {
		margin: 0.1rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.manage {
		font-size: 0.85rem;
		text-decoration: none;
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
</style>
