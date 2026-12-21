<script lang="ts">
	import Icon from './Icon.svelte';
	import Grip from './Grip.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import type { Project } from '#lib/gtd/projects.ts';
	import { dueInfo, formatDay } from '#lib/format.ts';
	import { tintCss } from '#lib/hues.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import type { Snippet } from 'svelte';

	type Named = { id: number; name: string; color?: string | null };
	let {
		project: p,
		today,
		areas,
		tags,
		coverUrl = null,
		draggable = false,
		dragging = false,
		trailing,
		ondragstart,
		ondragend
	}: {
		project: Project;
		today: number;
		areas: Named[];
		tags: Named[];
		coverUrl?: string | null;
		draggable?: boolean;
		dragging?: boolean;
		// Ação extra no fim do cartão (ex.: desvincular na página de um objetivo).
		trailing?: Snippet;
		ondragstart?: (e: DragEvent) => void;
		ondragend?: (e: DragEvent) => void;
	} = $props();

	const t = useT();
	const prefs = usePrefs();
	const area = $derived(areas.find((a) => a.id === p.areaId));
	const tagColor = (name: string) => tintCss(tags.find((x) => x.name === name)?.color) ?? null;
	const total = $derived(p.doneCount + p.openCount);
	const due = $derived(
		dueInfo(p.dueAt, today, {
			format: prefs().dateFormat,
			absolute: prefs().dueDisplay === 'absolute',
			lang: prefs().lang
		})
	);
	// Projetos concluídos mostram quando fecharam, no lugar de destaque dos fatos.
	const doneDay = $derived(
		p.state === 'completed' && p.completedAt != null ? formatDay(p.completedAt, prefs().dateFormat) : null
	);
</script>

<article
	class="card"
	class:dragging
	class:stalled={p.stalled}
	{draggable}
	title={draggable ? t('Arraste para mover o projeto') : undefined}
	style:--area={tintCss(area?.color) ?? undefined}
	{ondragstart}
	{ondragend}
>
	{#if draggable}<span class="handle" aria-hidden="true"><Grip /></span>{/if}
	<div class="tile" class:cover={coverUrl} style:background-image={coverUrl ? `url('${coverUrl}')` : undefined} aria-hidden="true">
		{#if !coverUrl}<Icon name="project" size={20} />{/if}
	</div>
	<div class="main">
		<div class="line">
			<a class="name" href={`/projects/${p.id}`} draggable="false">{p.name}</a>
			{#if area}<span class="chip tinted" style:--tint={tintCss(area.color) ?? 'var(--muted)'} title={t('Área')}>!{area.name}</span>{/if}
			{#each p.tags as tag (tag)}
				<span class="chip tinted" style:--tint={tagColor(tag) ?? 'var(--muted)'} title={t('Contexto')}>#{tag}</span>
			{/each}
			{#if p.executionMode === 'sequential'}<span class="chip">{t('sequencial')}</span>{/if}
		</div>
		{#if p.desiredOutcome}<p class="outcome"><Icon name="goal" size={13} /><span>{p.desiredOutcome}</span></p>{/if}
		{#if p.nextAction}
			<p class="next"><Icon name="next" size={14} /><span class="lbl">{t('Próxima ação')}:</span><span class="txt">{p.nextAction}</span></p>
		{:else if p.stalled}
			<p class="next warn"><Icon name="next" size={14} /><span>{t('Defina a próxima ação')}</span></p>
		{/if}
	</div>
	<div class="side">
		{#if total > 0}
			<ProgressBar done={p.doneCount} {total} label={t('Progresso')} tint={tintCss(area?.color)} />
		{:else}
			<span class="muted">{t('Sem ações')}</span>
		{/if}
		<div class="facts">
			{#if doneDay}<span class="doneat" title={t('Concluído')}><Icon name="check" size={13} />{doneDay}</span>{/if}
			{#if p.overdueCount}<span class="late">{p.overdueCount} {p.overdueCount === 1 ? t('atrasada') : t('atrasadas')}</span>{/if}
			{#if due}<span class="due" class:late={due.late} title={t('Prazo')}>{due.text}</span>{/if}
		</div>
	</div>
	{#if trailing}
		<div class="trail">{@render trailing()}</div>
	{/if}
</article>

<style>
	.card {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.7rem 0.9rem 0.7rem 1.1rem;
		margin-bottom: 0.45rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		box-shadow: inset 3px 0 0 var(--area, color-mix(in srgb, var(--muted) 45%, transparent));
		transition: border-color 0.12s ease, background 0.12s ease;
	}
	/* Acima do overlay do link esticado (.name::after): o botão de desvincular
	   (trailing) e o alça de arraste precisam responder ao clique. */
	.trail {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		color: var(--muted);
	}
	.card:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.card.stalled {
		border-color: color-mix(in srgb, var(--danger) 45%, var(--border));
	}
	.card[draggable='true'] {
		cursor: grab;
	}
	.card.dragging {
		opacity: 0.5;
	}
	.handle {
		position: absolute;
		left: 0.25rem;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		color: var(--muted);
		opacity: 0;
		transition: opacity 0.12s ease;
		/* Acima do overlay do link esticado para o arraste começar aqui. */
		z-index: 1;
	}
	.card:hover .handle {
		opacity: 1;
	}
	.tile {
		flex: none;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--area, var(--muted)) 16%, var(--surface-2));
		color: var(--area, var(--muted));
	}
	.tile.cover {
		background-size: cover;
		background-position: center;
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.name {
		font-weight: 600;
		font-size: 1.02rem;
		color: var(--text);
		text-decoration: none;
	}
	.name:hover {
		text-decoration: underline;
	}
	/* O link estica pelo cartão inteiro; chips e barra ficam só informativos. */
	.name::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 10px;
	}
	.chip {
		font-size: 0.76rem;
		padding: 0.08rem 0.5rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.chip.tinted {
		background: color-mix(in srgb, var(--tint) 22%, transparent);
		color: var(--tint);
	}
	.outcome,
	.next {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
		margin: 0;
		font-size: 0.86rem;
		color: var(--muted);
		min-width: 0;
	}
	.outcome :global(svg),
	.next :global(svg) {
		flex: none;
		align-self: center;
	}
	.outcome span,
	.next .txt {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.next .lbl {
		flex: none;
	}
	.next .txt {
		color: var(--text);
	}
	.next.warn {
		color: var(--danger);
	}
	.side {
		flex: none;
		width: 10.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		align-items: stretch;
	}
	.facts {
		display: flex;
		justify-content: flex-end;
		gap: 0.6rem;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.facts:empty {
		display: none;
	}
	.doneat {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		color: var(--muted);
	}
	.doneat :global(svg) {
		flex: none;
	}
	.late {
		color: var(--danger);
	}
	.muted {
		font-size: 0.8rem;
		color: var(--muted);
		text-align: right;
	}
	@media (max-width: 700px) {
		.card {
			flex-wrap: wrap;
		}
		.side {
			margin-left: 3.45rem;
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 0.8rem;
			width: calc(100% - 3.45rem);
		}
		.side :global(.progress) {
			flex: 1;
		}
	}
</style>
