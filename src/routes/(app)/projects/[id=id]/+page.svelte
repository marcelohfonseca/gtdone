<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectEditor from '#lib/components/ProjectEditor.svelte';
	import RapidEntry from '#lib/components/RapidEntry.svelte';
	import Cover from '#lib/components/Cover.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import { goto } from '$app/navigation';
	import { dueInfo } from '#lib/format.ts';
	import type { PageProps } from './$types';

	import { usePrefs, useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const prefs = usePrefs();
	const t = useT();
	let error = $state('');
	let editing = $state(false);
	const p = $derived(data.project);
	const area = $derived(data.areas.find((a) => a.id === p.areaId) ?? null);
	const areaColor = $derived(area?.color ?? null);
	const closed = $derived(p.state === 'completed' || p.state === 'trash');
	// Mesma exibição das linhas/cartões: respeita "Relativo/Absoluto" e fica vermelho quando vencido.
	const due = $derived(
		p.dueAt == null
			? null
			: dueInfo(p.dueAt, data.today, {
					format: prefs().dateFormat,
					absolute: prefs().dueDisplay === 'absolute',
					lang: prefs().lang
				})
	);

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

	// Concluir um projeto é um marco: além do som, pode ganhar confete na cor da
	// área, nascendo do checkbox. A origem é capturada antes do POST porque o
	// cabeçalho concluído substitui o controle no re-render.
	async function complete(e?: Event) {
		const r = (e?.currentTarget as HTMLElement | undefined)?.getBoundingClientRect();
		// Ações abertas: o usuário decide se fecham junto (senão ficam fora das listas
		// enquanto o projeto estiver concluído).
		const items =
			p.openCount > 0 && confirm(t('Concluir também as {n} ação(ões) abertas deste projeto?', { n: p.openCount }));
		error = (await postAction('updateProject', { id: p.id, complete: '1', items: items ? '1' : '0' })) ?? '';
		if (!error) {
			celebrate('project', {
				colors: [areaColor],
				x: r ? r.left + r.width / 2 : undefined,
				y: r ? r.top + r.height / 2 : undefined
			});
		}
	}
</script>

<svelte:head><title>{p.name} · GTDone</title></svelte:head>

{#if !closed}
	<Cover url={coverUrl} hasCover={data.cover != null} onupload={uploadCover} onremove={removeCover} />
	{#if !editing}
		<div class="phead" style:--area={areaColor}>
			<h1 class="titlerow">
				<input type="checkbox" aria-label={t('Concluir projeto')} onchange={complete} />
				<button class="name" onclick={() => (editing = true)}>
					{p.name}
					{#if p.notes}<span class="note-ico" title={t('Tem notas')}><Icon name="edit" size={14} /></span>{/if}
				</button>
				{#if area}
					<span
						class="chip"
						title={t('Área')}
						style:background={area.color ? `color-mix(in srgb, ${area.color} 22%, transparent)` : undefined}
						style:color={area.color ?? undefined}
					>!{area.name}</span>
				{/if}
				{#if due}<span class="due" class:late={due.late}>{t('Prazo')}: {due.text}</span>{/if}
				<button class="chev" aria-label={t('Editar projeto')} onclick={() => (editing = true)}><Icon name="chevron-down" size={16} /></button>
			</h1>
			{#if p.desiredOutcome}<p class="outcome"><Icon name="goal" size={16} />{p.desiredOutcome}</p>{/if}
		</div>
	{:else}
		<ProjectEditor
			project={p}
			areas={data.areas}
			contacts={data.contacts}
			tags={data.tags}
			onclose={() => (editing = false)}
			oncomplete={complete}
			onreopen={reopen}
			ontrash={trash}
		/>
	{/if}
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
	{#if p.stalled}<p class="warn">{t('Projeto ativo sem próxima ação — defina a próxima ação abaixo.')}</p>{/if}
	{#if p.executionMode === 'sequential' && !editing}<p class="muted note">{t('Execução sequencial: só a primeira ação aberta fica disponível em Próximas.')}</p>{/if}
	{#if prefs().rapidEntry === 'show'}
		<div class="entry"><RapidEntry listState="next" placeholder={t('Nova ação do projeto…')} projectId={p.id} /></div>
	{/if}
{:else}
	<div class="phead" style:--area={areaColor}>
		<h1 class="titlerow"><span class="name static">{p.name}</span></h1>
	</div>
	<p class="muted note">{p.state === 'completed' ? t('Projeto concluído.') : t('Projeto na lixeira.')}</p>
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
	showProject={false}
	emptyText={t('Nenhuma ação neste projeto.')}
	searchWithin={t('Buscar no projeto…')}
	groupBy="state"
	limitPerGroup={10}
/>

<style>
	/* Cabeçalho limpo abaixo da capa: sem cartão, só tipografia; o filete da área fecha o bloco. */
	.phead {
		padding: 0.9rem 0.1rem 0.75rem;
		box-shadow: inset 0 -3px 0 var(--area, transparent);
	}
	/* O nome do projeto é o h1 da página (o layout global estiliza main > h1; aqui só organizamos a linha). */
	.titlerow {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		flex-wrap: wrap;
		margin: 0;
		font-size: 1rem;
		font-weight: 400;
		letter-spacing: 0;
	}
	.name {
		all: unset;
		cursor: pointer;
		font-size: 1.5rem;
		font-weight: 600;
		letter-spacing: -0.025em;
		line-height: 1.2;
	}
	.name.static {
		cursor: default;
	}
	.name:focus-visible,
	.chev:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.note-ico {
		display: inline-flex;
		vertical-align: middle;
		margin-left: 0.35rem;
		color: var(--muted);
	}
	.chip {
		font-size: 0.8rem;
		padding: 0.15rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.due {
		font-size: 0.85rem;
		color: var(--muted);
	}
	.due.late {
		color: var(--danger);
	}
	.chev {
		all: unset;
		cursor: pointer;
		display: inline-flex;
		padding: 0.3rem;
		border-radius: 50%;
		color: var(--muted);
	}
	.chev:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.outcome {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0.45rem 0 0;
		color: var(--muted);
		font-size: 0.92rem;
	}
	/* Respiro entre o filete da área e a entrada sublinhada: duas linhas não colidem. */
	.entry {
		margin-top: 0.7rem;
	}
	.warn,
	.error,
	.note {
		margin: 0.45rem 0 0;
		font-size: 0.9rem;
		line-height: 1.4;
	}
	.warn,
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
	.muted {
		color: var(--muted);
	}
</style>
