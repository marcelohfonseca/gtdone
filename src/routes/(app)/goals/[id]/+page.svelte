<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { goto } from '$app/navigation';
	import { postAction } from '#lib/client/actions.ts';
	import GoalEditor from '#lib/components/GoalEditor.svelte';
	import Cover from '#lib/components/Cover.svelte';
	import { formatDay } from '#lib/format.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	const prefs = usePrefs();
	let error = $state('');
	let editing = $state(false);
	let itemPick = $state('');
	let projectPick = $state('');
	const g = $derived(data.goal);
	const area = $derived(data.areas.find((a) => a.id === g.areaId));
	const pct = $derived(g.linkCount ? Math.round((g.doneCount / g.linkCount) * 100) : 0);

	// Capa do objetivo: mesma mecânica dos projetos (actions com kind=goal).
	const coverUrl = $derived(
		data.cover ? `/api/cover/${g.id}?v=${data.cover.updatedAt}&kind=goal` : '/cover-default.svg'
	);
	async function uploadCover(file: File) {
		error = (await postAction('coverUpload', { id: g.id, kind: 'goal', cover: file })) ?? '';
	}
	async function removeCover() {
		error = (await postAction('coverRemove', { id: g.id, kind: 'goal' })) ?? '';
	}

	async function setStatus(status: string) {
		error = (await postAction('updateGoal', { id: g.id, status })) ?? '';
	}

	async function remove() {
		if (!confirm(t('Excluir este objetivo? Ações e projetos vinculados não são apagados.'))) return;
		error = (await postAction('deleteGoal', { id: g.id })) ?? '';
		if (!error) await goto('/goals');
	}

	async function link(kind: 'item' | 'project', targetId: string, op = 'link') {
		if (!targetId) return;
		error = (await postAction('goalLink', { goalId: g.id, kind, targetId, op })) ?? '';
		itemPick = projectPick = '';
	}
</script>

<svelte:head><title>{g.name} · GTDone</title></svelte:head>

<Cover url={coverUrl} hasCover={data.cover != null} onupload={uploadCover} onremove={removeCover} />

{#if !editing}
	<div class="card" style:--area={area?.color ?? null}>
		<button class="title" onclick={() => (editing = true)}><Icon name="goal" size={20} />{g.name}</button>
		{#if area}<span class="chip" style:background={area.color ? `color-mix(in srgb, ${area.color} 22%, transparent)` : undefined} style:color={area.color ?? undefined}>!{area.name}</span>{/if}
		{#if g.dueAt}<span class="muted small">{t('Prazo')}: {formatDay(g.dueAt, prefs().dateFormat)}</span>{/if}
		<button class="ghost" aria-label={t('Editar objetivo')} onclick={() => (editing = true)}><Icon name="chevron-down" size={15} /></button>
	</div>
	{#if g.description}<p class="muted">{g.description}</p>{/if}
{:else}
	<GoalEditor goal={g} areas={data.areas} onclose={() => (editing = false)} />
{/if}
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<div class="status">
	<span class="chip">{t(g.status === 'active' ? 'Ativo' : g.status === 'achieved' ? 'Alcançado' : 'Arquivado')}</span>
	<progress max="100" value={pct}></progress>
	<span class="muted small">{g.doneCount}/{g.linkCount} ({pct}%)</span>
	{#if g.status !== 'achieved'}<button class="ghost" onclick={() => setStatus('achieved')}>{t('Marcar como alcançado')}</button>{/if}
	{#if g.status !== 'active'}<button class="ghost" onclick={() => setStatus('active')}>{t('Reativar')}</button>{/if}
	{#if g.status === 'active'}<button class="ghost" onclick={() => setStatus('archived')}>{t('Arquivar')}</button>{/if}
	<button class="ghost" onclick={remove}>{t('Excluir')}</button>
</div>

<h3>{t('Vincular')}</h3>
<div class="pickers">
	<select bind:value={itemPick} onchange={() => link('item', itemPick)} aria-label={t('Vincular ação')}>
		<option value="">{t('+ Ação…')}</option>
		{#each data.candidateItems as i (i.id)}<option value={String(i.id)}>{i.title}</option>{/each}
	</select>
	<select bind:value={projectPick} onchange={() => link('project', projectPick)} aria-label={t('Vincular projeto')}>
		<option value="">{t('+ Projeto…')}</option>
		{#each data.candidateProjects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
	</select>
</div>

<h3>{t('Projetos')}</h3>
<ul>
	{#each data.links.projects as p (p.id)}
		<li>
			<a href={`/projects/${p.id}`} class:done={p.state === 'completed'}>{p.name}</a>
			<button class="ghost" aria-label={t('Desvincular')} onclick={() => link('project', String(p.id), 'unlink')}><Icon name="close" size={14} /></button>
		</li>
	{:else}
		<li class="muted">{t('Nenhum projeto vinculado.')}</li>
	{/each}
</ul>

<h3>{t('Ações')}</h3>
<ul>
	{#each data.links.items as i (i.id)}
		<li>
			<span class:done={i.state === 'completed'}>{i.title}</span>
			<span class="muted small">{i.state}</span>
			<button class="ghost" aria-label={t('Desvincular')} onclick={() => link('item', String(i.id), 'unlink')}><Icon name="close" size={14} /></button>
		</li>
	{:else}
		<li class="muted">{t('Nenhuma ação vinculada.')}</li>
	{/each}
</ul>

<style>
	.card {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 1.1rem 1rem 1.1rem 1.2rem;
		margin: 0.5rem 0 1rem;
		background: var(--surface);
		border-radius: 0.6rem;
		box-shadow:
			inset 3px 0 0 var(--area, color-mix(in srgb, var(--muted) 45%, transparent)),
			0 1px 4px rgb(0 0 0 / 0.14);
	}
	.card .title {
		all: unset;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: 1;
		cursor: pointer;
		font-size: 1.15rem;
		font-weight: 600;
	}
	.card .title :global(svg) {
		color: var(--muted);
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 0.8rem;
	}
	.status,
	.pickers {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.pickers select {
		max-width: 100%;
	}
	ul {
		list-style: none;
		padding: 0;
	}
	li {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--border);
	}
	.done {
		text-decoration: line-through;
		color: var(--muted);
	}
	.error {
		color: var(--danger);
	}
</style>
