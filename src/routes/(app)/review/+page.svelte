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
	// Varredura mental (fase da Entrada): lista de gatilhos do GTD, colapsável.
	let triggersOpen = $state(false);
	const TRIGGERS: string[] = [
		'Projetos começados e não terminados',
		'Projetos que devem ser começados',
		'Ligações a fazer ou devolver',
		'Emails e mensagens a enviar ou responder',
		'Casa: consertos, manutenção, compras',
		'Saúde: consultas, exames, remédios',
		'Finanças: contas, impostos, seguros',
		'Família: pendências com cada um',
		'Trabalho: pendências com colegas e com a chefia',
		'Compromissos que precisei adiar',
		'Aprendizado: cursos, leituras, aulas',
		'Viagens a planejar',
		'Se eu tivesse coragem… (o que eu faria?)',
		'Coletas e doações para fazer'
	];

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
	{#if data.horizons.goals.length || data.horizons.areas.length}
		<section class="horizons">
			<h2>{t('Horizontes: áreas e objetivos')}</h2>
			<ul>
				{#each data.horizons.goals as g (g.id)}
					<li class="warn-line">
						<a href={`/goals/${g.id}`}>{g.name}</a>
						{#if g.linkCount === 0}
							<span class="chip warn">{t('sem projetos nem ações vinculados')}</span>
						{/if}
						{#if g.dueAt != null && g.dueAt < data.today + 30 * 86_400_000}
							{@const gdue = dueInfo(g.dueAt, data.today, { format: prefs().dateFormat, lang: prefs().lang })}
							<span class="chip" class:late={gdue?.late}>{t('Prazo')}: {gdue?.text}</span>
						{/if}
					</li>
				{/each}
				{#each data.horizons.areas as a (a.id)}
					<li class="warn-line">
						<a href={`/tags/areas/${a.id}`}>!{a.name}</a>
						<span class="chip warn">{t('área sem ações abertas nem projetos')}</span>
					</li>
				{/each}
			</ul>
			<p class="muted small">{t('Olhar semanal para os níveis acima da pista: metas ainda fazem sentido? Áreas paradas merecem um projeto ou podem ser arquivadas?')}</p>
		</section>
	{/if}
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
	{#if data.name === 'inbox'}
		<section class="triggers">
			<button
				type="button"
				class="trigger-toggle"
				aria-expanded={triggersOpen}
				onclick={() => (triggersOpen = !triggersOpen)}
			>
				<Icon name={triggersOpen ? 'chevron-down' : 'chevron-right'} size={14} />
				{t('Varredura mental (lista de gatilhos)')}
			</button>
			{#if triggersOpen}
				<ul class="trigger-list">
					{#each TRIGGERS as tg (tg)}
						<li>{t(tg)}</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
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
	/* Varredura mental: gatilhos colapsáveis acima da Entrada. */
	.triggers {
		margin-bottom: 0.75rem;
	}
	.trigger-toggle {
		all: unset;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		cursor: pointer;
		padding: 0.3rem 0.5rem;
		border-radius: 0.4rem;
		color: var(--accent);
		font-size: 0.9rem;
	}
	.trigger-toggle:hover {
		background: var(--surface-2);
	}
	.trigger-list {
		margin: 0.35rem 0 0;
		padding: 0.5rem 0.75rem 0.5rem 1.1rem;
		background: var(--surface-2);
		border-radius: 0.5rem;
		list-style: disc;
		font-size: 0.88rem;
		color: var(--muted);
		columns: 2;
		column-gap: 1.5rem;
	}
	.trigger-list li {
		break-inside: avoid;
		padding: 0.15rem 0;
	}
	@media (max-width: 700px) {
		.trigger-list {
			columns: 1;
		}
	}
	/* Horizontes da revisão: objetivos estagnados e áreas silenciosas. */
	.horizons {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		padding: 0.75rem 0.9rem;
		margin-bottom: 1rem;
	}
	.horizons h2 {
		margin: 0 0 0.4rem;
		font-size: 0.95rem;
	}
	.horizons ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.warn-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		padding: 0.2rem 0;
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
		color: var(--on-accent);
		border-color: var(--accent);
	}
</style>
