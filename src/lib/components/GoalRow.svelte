<script lang="ts">
	import Icon from './Icon.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import type { Goal } from '#lib/gtd/goals.ts';
	import { dueInfo } from '#lib/format.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';

	type Named = { id: number; name: string; color?: string | null };
	let {
		goal: g,
		today,
		areas,
		coverUrl = null
	}: { goal: Goal; today: number; areas: Named[]; coverUrl?: string | null } = $props();

	const t = useT();
	const prefs = usePrefs();
	const area = $derived(areas.find((a) => a.id === g.areaId));
	const closed = $derived(g.status !== 'active');
	const due = $derived(
		g.status === 'active'
			? dueInfo(g.dueAt, today, {
					format: prefs().dateFormat,
					absolute: prefs().dueDisplay === 'absolute',
					lang: prefs().lang
				})
			: null
	);
	const pct = $derived(g.linkCount ? Math.round((g.doneCount / g.linkCount) * 100) : 0);
</script>

<article class="card" class:closed style:--area={tintCss(area?.color) ?? undefined}>
	<div class="tile" class:cover={coverUrl} style:background-image={coverUrl ? `url('${coverUrl}')` : undefined} aria-hidden="true">
		{#if !coverUrl}<Icon name={g.status === 'achieved' ? 'logbook' : 'goal'} size={20} />{/if}
	</div>
	<div class="main">
		<div class="line">
			<a class="name" href={`/goals/${g.id}`}>{g.name}</a>
			{#if area}<span class="chip tinted" style:--tint={tintCss(area.color) ?? 'var(--muted)'} title={t('Área')}>!{area.name}</span>{/if}
		</div>
		{#if g.description}<p class="desc">{g.description}</p>{/if}
		<p class="links">
			{#if g.linkCount === 0}
				<span>{t('Nada vinculado ainda')}</span>
			{:else}
				{#if g.projectCount}<span class="ico"><Icon name="project" size={13} />{g.projectCount} {g.projectCount === 1 ? t('projeto') : t('projetos')}</span>{/if}
				{#if g.itemCount}<span class="ico"><Icon name="checklist" size={13} />{g.itemCount} {g.itemCount === 1 ? t('ação') : t('ações')}</span>{/if}
			{/if}
		</p>
	</div>
	<div class="side">
		{#if g.linkCount > 0}
			<ProgressBar done={g.doneCount} total={g.linkCount} label={t('Progresso')} tint={tintCss(area?.color)} />
			<div class="facts"><span>{pct}%</span></div>
		{:else}
			<div class="facts"></div>
		{/if}
		{#if due}<div class="facts"><span class="due" class:late={due.late} title={t('Prazo')}>{due.text}</span></div>{/if}
	</div>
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
		transition: border-color 0.12s ease;
	}
	.card:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.card.closed {
		opacity: 0.78;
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
	.desc {
		margin: 0;
		font-size: 0.86rem;
		color: var(--muted);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
		margin: 0;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.ico {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.side {
		flex: none;
		width: 10.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.facts {
		display: flex;
		justify-content: flex-end;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.facts:empty {
		display: none;
	}
	.late {
		color: var(--danger);
	}
	@media (max-width: 700px) {
		.card {
			flex-wrap: wrap;
		}
		.side {
			margin-left: 3.45rem;
			width: calc(100% - 3.45rem);
		}
	}
</style>
