<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectEditor from '#lib/components/ProjectEditor.svelte';
	import RapidEntry from '#lib/components/RapidEntry.svelte';
	import Cover from '#lib/components/Cover.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { goto } from '$app/navigation';
	import { formatDay } from '#lib/format.ts';
	import type { PageProps } from './$types';

	import { usePrefs, useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const prefs = usePrefs();
	const t = useT();
	let error = $state('');
	let editing = $state(false);
	const p = $derived(data.project);
	const areaColor = $derived(data.areas.find((a) => a.id === p.areaId)?.color ?? null);
	const closed = $derived(p.state === 'completed' || p.state === 'trash');

	// Capa do projeto: upload/remoção via actions; a banda usa a capa salva ou a padrão embutida.
	const coverUrl = $derived(
		data.cover ? `/api/cover/${p.id}?v=${data.cover.updatedAt}` : '/cover-default.svg'
	);
	async function uploadCover(file: File) {
		error = (await postAction('coverUpload', { id: p.id, cover: file })) ?? '';
	}
	async function removeCover() {
		error = (await postAction('coverRemove', { id: p.id })) ?? '';
	}

	async function reopen() {
		error = (await postAction('updateProject', { id: p.id, reopen: '1' })) ?? '';
	}

	async function trash() {
		if (!confirm(t('Enviar este projeto e suas ações abertas para a lixeira?'))) return;
		error = (await postAction('updateProject', { id: p.id, trash: '1' })) ?? '';
		if (!error) editing = false;
	}

	async function restore() {
		error = (await postAction('updateProject', { id: p.id, restore: '1' })) ?? '';
	}

	async function purge() {
		if (!confirm(t('Excluir definitivamente? Isso não pode ser desfeito.'))) return;
		error = (await postAction('updateProject', { id: p.id, purge: '1' }, '/inbox')) ?? '';
		if (!error) await goto('/trash');
	}

	async function complete() {
		error = (await postAction('updateProject', { id: p.id, complete: '1' })) ?? '';
	}
</script>

<svelte:head><title>{p.name} · GTDone</title></svelte:head>

{#if !closed}
	<Cover url={coverUrl} hasCover={data.cover != null} onupload={uploadCover} onremove={removeCover} />
	{#if !editing}
		<div class="card" style:--area={areaColor}>
			<input type="checkbox" aria-label={t('Concluir projeto')} onchange={complete} />
			<button class="title" onclick={() => (editing = true)}>{p.name}{#if p.notes}<span class="muted note-ico" title={t('Tem notas')}><Icon name="edit" size={14} /></span>{/if}</button>
			{#if p.dueAt}<span class="muted small">{t('Prazo')}: {formatDay(p.dueAt, prefs().dateFormat)}</span>{/if}
			<button class="ghost" aria-label={t('Editar projeto')} aria-expanded="false" onclick={() => (editing = true)}><Icon name="chevron-down" size={15} /></button>
		</div>
		{#if p.desiredOutcome}<p class="outcome"><Icon name="goal" size={16} />{p.desiredOutcome}</p>{/if}
	{:else}
		<ProjectEditor
			project={p}
			areas={data.areas}
			contacts={data.contacts}
			tags={data.tags}
			onclose={() => (editing = false)}
			oncomplete={complete}
			ontrash={trash}
		/>
	{/if}
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
	{#if p.stalled}<p class="warn">{t('Projeto ativo sem próxima ação — defina a próxima ação abaixo.')}</p>{/if}
	{#if p.executionMode === 'sequential' && !editing}<p class="muted">{t('Execução sequencial: só a primeira ação aberta fica disponível em Próximas.')}</p>{/if}
	{#if prefs().rapidEntry === 'show'}<RapidEntry listState="next" placeholder={t('Nova ação do projeto…')} projectId={p.id} />{/if}
{:else}
	<div class="card">
		<span class="title static">{p.name}</span>
	</div>
	<p class="muted">{p.state === 'completed' ? t('Projeto concluído.') : t('Projeto na lixeira.')}</p>
	{#if p.state === 'completed'}<button class="ghost" onclick={reopen}>{t('Reabrir projeto')}</button>{/if}
	{#if p.state === 'trash'}
		<button class="ghost" onclick={restore}>{t('Restaurar')}</button>
		<button class="ghost danger" onclick={purge}>{t('Excluir definitivamente')}</button>
	{/if}
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
{/if}

<ItemList
	items={data.items}
	today={data.today}
	projects={data.projects}
	areas={data.areas}
	contacts={data.contacts}
	tags={data.tags}
	showArea={data.filter.area == null}
	emptyText={t('Nenhuma ação neste projeto.')}
	groupBy="state"
	limitPerGroup={10}
/>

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
		flex: 1;
		cursor: pointer;
		font-size: 1.15rem;
		font-weight: 600;
	}
	.card .title.static {
		cursor: default;
	}
	.outcome,
	.muted {
		color: var(--muted);
	}
	.outcome {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.note-ico {
		display: inline-flex;
		vertical-align: middle;
		margin-left: 0.35rem;
	}
	.small {
		font-size: 0.8rem;
	}
	.warn,
	.error {
		color: var(--danger);
	}
</style>
