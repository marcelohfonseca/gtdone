<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { goto } from '$app/navigation';
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import GoalEditor from '#lib/components/GoalEditor.svelte';
	import Cover from '#lib/components/Cover.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
	import { dueInfo } from '#lib/format.ts';
	import { tintCss } from '#lib/hues.ts';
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
	// Mesma exibição das linhas/cartões: respeita "Relativo/Absoluto" e fica vermelho quando vencido.
	const due = $derived(
		g.dueAt == null
			? null
			: dueInfo(g.dueAt, data.today, {
					format: prefs().dateFormat,
					absolute: prefs().dueDisplay === 'absolute',
					lang: prefs().lang
				})
	);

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

	// Alcançar um objetivo é um marco: além do som, pode ganhar confete na cor da
	// área, nascendo do controle. Só celebra quando o status realmente muda para
	// alcançado (reativar/arquivar não celebra).
	async function setStatus(status: string, e?: Event) {
		const was = g.status;
		const r = (e?.currentTarget as HTMLElement | undefined)?.getBoundingClientRect();
		error = (await postAction('updateGoal', { id: g.id, status })) ?? '';
		if (!error && status === 'achieved' && was !== 'achieved') {
			celebrate('goal', {
				colors: [area?.color ?? null],
				x: r ? r.left + r.width / 2 : undefined,
				y: r ? r.top + r.height / 2 : undefined
			});
		}
	}

	async function remove() {
		if (!confirm(t('Excluir este objetivo? Ações e projetos vinculados não são apagados.'))) return;
		error = (await postAction('deleteGoal', { id: g.id })) ?? '';
		if (!error) await goto('/goals');
	}

	// O checkbox do cabeçalho alterna alcançado/ativo, como o concluir dos projetos.
	function toggleAchieved(e: Event) {
		setStatus(g.status === 'achieved' ? 'active' : 'achieved', e);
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
	<div class="phead" style:--area={tintCss(area?.color) ?? null}>
		<h1 class="titlerow">
			<input
				type="checkbox"
				checked={g.status === 'achieved'}
				aria-label={g.status === 'achieved' ? t('Reativar') : t('Marcar como alcançado')}
				onchange={toggleAchieved}
			/>
			<button class="name" onclick={() => (editing = true)}>{g.name}</button>
			{#if area}
				<span
					class="chip"
					style:background={area.color ? `color-mix(in srgb, ${tintCss(area.color)} 22%, transparent)` : undefined}
					style:color={area.color ? tintCss(area.color) : undefined}
				>!{area.name}</span>
			{/if}
			{#if due}<span class="due" class:late={due.late}>{t('Prazo')}: {due.text}</span>{/if}
			<button class="chev" aria-label={t('Editar objetivo')} onclick={() => (editing = true)}><Icon name="chevron-down" size={16} /></button>
		</h1>
		{#if g.description}<p class="desc">{g.description}</p>{/if}
	</div>
{:else}
	<GoalEditor goal={g} areas={data.areas} onclose={() => (editing = false)} />
{/if}

<div class="status">
	<div class="seg" role="radiogroup" aria-label={t('Status')}>
		{#each [['active', 'Ativo'], ['achieved', 'Alcançado'], ['archived', 'Arquivado']] as [v, label] (v)}
			<button type="button" role="radio" aria-checked={g.status === v} class:on={g.status === v} onclick={(e) => setStatus(v, e)}>{t(label)}</button>
		{/each}
	</div>
	<progress max="100" value={pct} aria-label={t('Progresso')}></progress>
	<span class="muted small">{g.doneCount}/{g.linkCount} ({pct}%)</span>
	<button class="ghost danger" onclick={remove}>{t('Excluir')}</button>
</div>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<h3 class="sect">{t('Projetos')}</h3>
<div class="add">
	<select bind:value={projectPick} onchange={() => link('project', projectPick)} aria-label={t('Vincular projeto')}>
		<option value="">{t('+ Projeto…')}</option>
		{#each data.candidateProjects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
	</select>
</div>
{#if data.linkedProjects.length}
	{#each data.linkedProjects as p (p.id)}
		<ProjectRow
			project={p}
			today={data.today}
			areas={data.areas}
			tags={data.tags}
			coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
		>
			{#snippet trailing()}
				<button class="unlink" aria-label={t('Desvincular')} title={t('Desvincular')} onclick={() => link('project', String(p.id), 'unlink')}>
					<Icon name="close" size={14} />
				</button>
			{/snippet}
		</ProjectRow>
	{/each}
{:else}
	<p class="empty-line">{t('Nenhum projeto vinculado.')}</p>
{/if}

<h3 class="sect">{t('Ações')}</h3>
<div class="add">
	<select bind:value={itemPick} onchange={() => link('item', itemPick)} aria-label={t('Vincular ação')}>
		<option value="">{t('+ Ação…')}</option>
		{#each data.candidateItems as i (i.id)}<option value={String(i.id)}>{i.title}</option>{/each}
	</select>
</div>
{#if data.linkedItems.length}
	<!-- Mesma exibição da página de um projeto: agrupada por estado (Próximas, Depois…),
	     com o limite por grupo das preferências e o desvincular no fim de cada linha. -->
	<ItemList
		items={data.linkedItems}
		today={data.today}
		projects={data.projects}
		areas={data.areas}
		contacts={data.contacts}
		tags={data.tags}
		groupBy="state"
		limitPerGroup={Number(prefs().projectGroupLimit)}
		searchWithin={t('Buscar no objetivo…')}
		emptyText={t('Nenhuma ação vinculada.')}
	>
		{#snippet rowTrailing(i)}
			<button class="unlink" aria-label={t('Desvincular')} title={t('Desvincular')} onclick={() => link('item', String(i.id), 'unlink')}>
				<Icon name="close" size={14} />
			</button>
		{/snippet}
	</ItemList>
{:else}
	<p class="empty-line">{t('Nenhuma ação vinculada.')}</p>
{/if}

<style>
	/* Mesmo cabeçalho limpo da página de projeto: capa em cima, nome como h1, filete da área fechando o bloco. */
	.phead {
		padding: 0.9rem 0.1rem 0.75rem;
		box-shadow: inset 0 -3px 0 var(--area, transparent);
	}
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
	.name:focus-visible,
	.chev:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
		border-radius: 3px;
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
	.desc {
		margin: 0.45rem 0 0;
		color: var(--muted);
		font-size: 0.92rem;
	}
	.chip {
		font-size: 0.8rem;
		padding: 0.15rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	/* Linha de status/progresso: primeira fileira após o filete, como a entrada na página de projeto. */
	.status {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		flex-wrap: wrap;
		margin-top: 0.7rem;
	}
	.seg {
		display: flex;
		padding: 2px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.45rem;
	}
	.seg button {
		padding: 0.2rem 0.5rem;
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
		color: var(--on-accent, #fff);
	}
	.seg button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	/* Botões da linha (Excluir) na mesma altura e proporção da caixa segmentada. */
	.status .seg,
	.status button.ghost {
		height: 1.85rem;
		box-sizing: border-box;
	}
	.status button.ghost {
		font-size: 0.85rem;
		padding: 0.2rem 0.6rem;
	}
	.status progress {
		flex: none;
		width: 9rem;
		max-width: 40vw;
		height: 0.55rem;
		accent-color: var(--accent);
	}
	.status .danger {
		margin-left: auto;
		color: var(--danger);
		border-color: color-mix(in srgb, var(--danger) 40%, var(--border));
	}
	.status .danger:hover {
		background: color-mix(in srgb, var(--danger) 10%, transparent);
	}
	.sect {
		margin: 1.5rem 0 0.5rem;
		font-size: 0.85rem;
		line-height: 1.35;
		text-transform: uppercase;
		letter-spacing: 0.055em;
		color: var(--muted);
	}
	/* Vínculo como fileira sublinhada no topo de cada seção, na linguagem da entrada rápida. */
	.add {
		margin: 0 0 0.6rem;
	}
	.add select {
		width: 100%;
		box-sizing: border-box;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.35rem 0.1rem;
		font-size: 0.9rem;
		color: var(--muted);
	}
	.add select:focus {
		border-bottom-color: var(--accent);
		color: var(--text);
	}
	/* Vínculos: cartões e linhas reais; desvincular fica no fim, discreto até o hover. */
	.unlink {
		all: unset;
		cursor: pointer;
		display: inline-flex;
		padding: 0.3rem;
		border-radius: 50%;
		color: var(--muted);
	}
	.unlink:hover {
		background: var(--surface-2);
		color: var(--danger);
	}
	.unlink:focus-visible {
		outline: 2px solid var(--accent);
	}
	.empty-line {
		margin: 0.3rem 0 0.6rem;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 0.8rem;
	}
	.error {
		color: var(--danger);
		margin: 0.45rem 0 0;
		font-size: 0.9rem;
	}
</style>
