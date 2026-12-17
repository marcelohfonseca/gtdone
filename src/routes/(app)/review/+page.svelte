<script lang="ts">
	import { postAction } from '#lib/client/actions.ts';
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import { dueInfo, formatDay } from '#lib/format.ts';
	import type { PageProps } from './$types';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const t = useT();
	const prefs = usePrefs();

	const COPY: Record<string, [string, string, string]> = {
		inbox: ['Caixa de entrada', 'Esvazie a mente: esclareça cada item e decida a próxima ação, o destino ou se pode ser descartado.', 'Caixa vazia — ótimo!'],
		calendar: ['Calendário', 'Revise a semana passada em busca de pendências e olhe as próximas semanas para antecipar preparações.', 'Nenhum item com data neste período.'],
		projects: ['Projetos ativos', 'O resultado desejado ainda faz sentido? Cada projeto ativo tem uma próxima ação física e clara?', 'Nenhum projeto ativo neste escopo.'],
		next: ['Próximas ações', 'As ações ainda são relevantes, claras e executáveis? Atualize ou descarte o que ficou obsoleto.', 'Nenhuma próxima ação.'],
		waiting: ['Aguardando', 'Confira quem ficou responsável, se algo chegou e se é hora de fazer acompanhamento.', 'Nada aguardando.'],
		scheduled: ['Agendadas', 'Confira datas de início e se algo precisa de preparação antes de ficar disponível.', 'Nada agendado.'],
		someday: ['Algum dia / Talvez', 'Faça uma varredura: alguma ideia merece virar projeto ou ação? Algo já pode ser descartado? Não precisa decidir tudo hoje.', 'Nada guardado.'],
		summary: ['Revisão em dia', 'Seu sistema está atualizado o suficiente para confiar nele. Não é preciso mudar um item só para marcar a revisão como concluída.', '']
	};
	const PHASE: Record<string, string> = {
		inbox: 'Esvaziar a mente',
		calendar: 'Ficar em dia',
		projects: 'Ficar em dia',
		next: 'Ficar em dia',
		waiting: 'Ficar em dia',
		scheduled: 'Ficar em dia',
		someday: 'Ficar criativo',
		summary: 'Fechamento'
	};
	let drafts = $state<Record<number, string>>({});
	let errors = $state<Record<number, string>>({});

	async function addNext(id: number) {
		const title = (drafts[id] ?? '').trim();
		if (!title) return;
		const err = await postAction('capture', { title, state: 'next', projectId: id });
		errors[id] = err ? t.msg(err) : '';
		if (!err) drafts[id] = '';
	}

	// Alinha a área do projeto e das ações divergentes dela ('none' remove a área).
	async function alignArea(projectId: number, value: string) {
		if (!value) return;
		const err = await postAction('alignProjectArea', { id: projectId, areaId: value === 'none' ? 'none' : value });
		errors[projectId] = err ? t.msg(err) : '';
	}

	const areaLabel = (id: number) => data.areas.find((a) => a.id === id)?.name ?? '';
	const copy = $derived(COPY[data.name]);
	const last = $derived(data.name === 'summary');
	const areaName = $derived(
		data.filter.area === 'none'
			? t('Sem área')
			: data.areas.find((area) => area.id === data.filter.area)?.name ?? t('Todas as áreas')
	);
	const hasAreaFilter = $derived(data.filter.area !== null);
	const scopeHref = $derived(
		`/review?step=${data.step}&scope=${data.areaScope === 'all' ? 'current' : 'all'}`
	);

	function stepHref(step: number) {
		return `/review?step=${step}${data.areaScope === 'all' ? '&scope=all' : ''}`;
	}

	function formatDate(day: number) {
		return formatDay(day, prefs().dateFormat);
	}
</script>

<svelte:head><title>{t('Revisão semanal')} · GTDone</title></svelte:head>

<div class="meta">
	<p class="step">{t('Revisão semanal · passo {n} de {total}', { n: data.step + 1, total: data.total })}</p>
	<span class="phase">{t(PHASE[data.name])}</span>
	<span class="scope">{t('Escopo')}: {data.areaScope === 'all' ? t('Todas as áreas') : areaName}</span>
	{#if hasAreaFilter}
		<a class="scope-toggle" href={scopeHref}>
			{data.areaScope === 'all' ? t('Usar área atual') : t('Revisar todas as áreas')}
		</a>
	{/if}
</div>
<progress max={data.total} value={data.step + 1} aria-label={t('Progresso')}></progress>
<h1 class="titled"><Icon name="review" size={24} />{t(copy[0])}</h1>
<p class="muted">{t(copy[1])}</p>

{#if data.name === 'projects'}
	<ul>
		{#each data.reviewProjects as p (p.id)}
			{@const due = dueInfo(p.dueAt, data.today, {
				format: prefs().dateFormat,
				absolute: prefs().dueDisplay === 'absolute',
				lang: prefs().lang
			})}
			<li class:stalled={p.stalled}>
				<div class="head">
					<a href={`/projects/${p.id}`}>{p.name}</a>
					{#if due}<span class="chip" class:late={due.late}>{t('Prazo')}: {due.text}</span>{/if}
					{#if p.stalled}<span class="chip warn">{t('sem próxima ação')}</span>{/if}
				</div>
				{#if p.desiredOutcome}<p class="outcome">{t('Resultado desejado')}: {p.desiredOutcome}</p>{/if}
				<p class="muted small">{t('{n} ações abertas', { n: p.openCount })}</p>
				{#if p.divergentAreas?.length}
					<div class="area-fix">
						<span class="warn small">{t('Ações com área diferente do projeto:')}</span>
						{#each p.divergentAreas as d (d.areaId)}
							<span class="chip warn">!{areaLabel(d.areaId)} · {d.count}</span>
						{/each}
						<select
							aria-label={t('Alinhar área de {name}', { name: p.name })}
							onchange={(e) => void alignArea(p.id, e.currentTarget.value)}
						>
							<option value="">{t('Alinhar área…')}</option>
							{#if p.areaId}<option value="none">{t('Sem área')}</option>{/if}
							{#each data.areas as a (a.id)}
								{#if a.id !== p.areaId}<option value={String(a.id)}>!{a.name}</option>{/if}
							{/each}
						</select>
					</div>
				{/if}
				{#if p.stalled}
					<input
						class="add"
						placeholder={t('Próxima ação para este projeto… (Enter para adicionar)')}
						aria-label={t('Próxima ação para {name}', { name: p.name })}
						bind:value={drafts[p.id]}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								void addNext(p.id);
							}
						}}
					/>
					{#if errors[p.id]}<span class="err">{errors[p.id]}</span>{/if}
				{/if}
			</li>
		{:else}
			<li class="muted">{t(copy[2])}</li>
		{/each}
	</ul>
{:else if data.name === 'calendar'}
	<section class="calendar-review">
		<h2>{t('Últimos 7 dias')} · {formatDate(data.today - 7 * 86_400_000)} – {formatDate(data.today)}</h2>
		<ItemList
			items={data.calendarRecent}
			today={data.today}
			projects={data.projects}
			areas={data.areas}
			contacts={data.contacts}
			tags={data.tags}
			showArea={data.areaScope === 'all' || data.filter.area == null}
			emptyText={t('Nenhum item com data neste período.')}
		/>
		<h2>{t('Próximos 28 dias')} · {formatDate(data.today + 86_400_000)} – {formatDate(data.today + 28 * 86_400_000)}</h2>
		<ItemList
			items={data.calendarUpcoming}
			today={data.today}
			projects={data.projects}
			areas={data.areas}
			contacts={data.contacts}
			tags={data.tags}
			showArea={data.areaScope === 'all' || data.filter.area == null}
			emptyText={t('Nenhum item com data neste período.')}
		/>
	</section>
{:else if data.name === 'summary'}
	<section class="summary">
		<h2>{t('Antes de encerrar')}</h2>
		<ul>
			<li>{t('A caixa de entrada foi esclarecida e as novas pendências foram capturadas?')}</li>
			<li>{t('O calendário passado e futuro foi revisado?')}</li>
			<li>{t('Cada projeto ativo tem uma próxima ação clara?')}</li>
			<li>{t('Há algo para cobrar ou alguma ideia para incubar?')}</li>
		</ul>
		<p class="muted">{t('Você pode concluir mesmo sem alterar nada. A revisão serve para recuperar confiança no sistema, não para atingir uma lista perfeita.')}</p>
	</section>
{:else}
	<ItemList
		items={data.items}
		today={data.today}
		projects={data.projects}
		areas={data.areas}
		contacts={data.contacts}
		tags={data.tags}
		showArea={data.areaScope === 'all' || data.filter.area == null}
		emptyText={t(copy[2])}
	/>
{/if}

<div class="nav">
	{#if data.step > 0}<a class="btn" href={stepHref(data.step - 1)}>{t('← Anterior')}</a>{/if}
	{#if last}
		<a class="btn primary" href="/inbox">{t('Concluir revisão')}</a>
	{:else}
		<a class="btn primary" href={stepHref(data.step + 1)}>{t('Próximo →')}</a>
	{/if}
</div>

<style>
	.step,
	.muted {
		color: var(--muted);
		font-size: 0.92rem;
	}
	.meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 0.8rem;
		margin-bottom: 0.5rem;
	}
	.meta p {
		margin: 0;
	}
	.phase,
	.scope {
		font-size: 0.82rem;
		padding: 0.2rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.scope-toggle {
		font-size: 0.85rem;
	}
	progress {
		width: 100%;
	}
	ul {
		list-style: none;
		padding: 0;
	}
	li {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--border);
	}
	li.stalled {
		padding: 0.6rem 0.75rem;
		margin: 0.4rem 0;
		border: 1px solid var(--border);
		border-left: 3px solid var(--danger);
		border-radius: 6px;
		background: var(--surface);
	}
	.head {
		display: flex;
		gap: 0.75rem;
		align-items: center;
	}
	.add {
		width: 100%;
		box-sizing: border-box;
	}
	.err {
		color: var(--danger);
		font-size: 0.85rem;
	}
	.outcome {
		margin: 0.2rem 0;
	}
	.small {
		font-size: 0.82rem;
		margin: 0;
	}
	.calendar-review h2,
	.summary h2 {
		font-size: 1.05rem;
		margin: 1.5rem 0 0.5rem;
	}
	.summary li {
		padding: 0.4rem 0;
	}
	.chip {
		font-size: 0.8rem;
		padding: 0.15rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	/* Prazo vencido, como nas linhas e cartões do app. */
	.chip.late {
		color: var(--danger);
	}
	.chip.warn {
		background: var(--danger);
		color: #fff;
	}
	/* Aviso de área divergente: chips + seletor de alinhamento na mesma fileira. */
	.area-fix {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.35rem;
	}
	.area-fix select {
		padding: 0.2rem 0.45rem;
		font-size: 0.85rem;
	}
	.warn.small {
		font-size: 0.82rem;
	}
	.nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1.5rem;
	}
	.btn {
		padding: 0.45rem 0.9rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		text-decoration: none;
		color: var(--text);
	}
	.btn.primary {
		background: var(--accent);
		color: #fff;
		border-color: var(--accent);
	}
</style>
