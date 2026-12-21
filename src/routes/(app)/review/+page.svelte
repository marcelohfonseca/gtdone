<script lang="ts">
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import ProjectRow from '#lib/components/ProjectRow.svelte';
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
		later: ['Depois', 'Ações que você fará, mas não agora: ainda fazem sentido? Alguma já pode virar próxima ação?', 'Nada para depois.'],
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
		later: 'Ficar em dia',
		someday: 'Ficar criativo',
		summary: 'Fechamento'
	};
	let drafts = $state<Record<number, string>>({});
	let errors = $state<Record<number, string>>({});
	// Filtro de texto da fase de projetos (mesma pílula da página de projetos).
	let query = $state('');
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

	// Mesmo agrupamento padrão das listas correspondentes: a revisão acompanha a listagem normal.
	const groupBy = $derived.by(() => {
		if (data.name === 'next' || data.name === 'later' || data.name === 'someday') return 'project';
		if (data.name === 'waiting') return 'contact';
		if (data.name === 'scheduled') return 'schedule';
		return 'none';
	});
	const limitPerGroup = $derived(groupBy === 'none' ? 0 : Number(prefs().listGroupLimit));

	// Estatísticas da fase de projetos, no padrão da página de projetos.
	const stalledCount = $derived(data.reviewProjects.filter((p) => p.stalled).length);
	const openActions = $derived(data.reviewProjects.reduce((n, p) => n + p.openCount, 0));
	const overdueCount = $derived(
		data.reviewProjects.filter((p) => p.dueAt != null && p.dueAt < data.today).length
	);
	const needle = $derived(query.trim().toLocaleLowerCase());
	const shownProjects = $derived(
		needle
			? data.reviewProjects.filter((p) =>
					[p.name, p.desiredOutcome, p.nextAction ?? '', ...p.tags]
						.join(' ')
						.toLocaleLowerCase()
						.includes(needle)
				)
			: data.reviewProjects
	);

	function stepHref(step: number) {
		return `/review?step=${step}${data.areaScope === 'all' ? '&scope=all' : ''}`;
	}

	function formatDate(day: number) {
		return formatDay(day, prefs().dateFormat);
	}
</script>

<svelte:head><title>{t('Revisão semanal')} · {t(copy[0])} · GTDone</title></svelte:head>

<!-- Topo: informações do passo à esquerda, navegação Anterior/Próximo à direita. -->
<div class="topbar">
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
	<div class="nav">
		{#if data.step > 0}<a class="btn" href={stepHref(data.step - 1)}>{t('← Anterior')}</a>{/if}
		{#if last}
			<a
				class="btn primary"
				href="/inbox"
				onclick={(e) => {
					// Fechar a revisão é um marco: confete nasce do botão, como ao concluir projeto/objetivo.
					const r = e.currentTarget.getBoundingClientRect();
					celebrate('project', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
				}}
			>
				{t('Concluir revisão')}
			</a>
		{:else}
			<a class="btn primary" href={stepHref(data.step + 1)}>{t('Próximo →')}</a>
		{/if}
	</div>
</div>
<progress max={data.total} value={data.step + 1} aria-label={t('Progresso')}></progress>
<h1 class="titled"><Icon name="review" size={24} />{t('Revisão semanal')}</h1>
<h2 class="steptitle">{t(copy[0])}</h2>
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
	{#if data.reviewProjects.length}
		<div class="toolbar">
			<div class="stats">
				<span class="stat"><strong>{data.reviewProjects.length}</strong> {data.reviewProjects.length === 1 ? t('ativo') : t('ativos')}</span>
				<span class="stat"><strong>{openActions}</strong> {openActions === 1 ? t('ação aberta') : t('ações abertas')}</span>
				{#if stalledCount}<span class="stat warn"><strong>{stalledCount}</strong> {t('sem próxima ação')}</span>{/if}
				{#if overdueCount}<span class="stat warn"><strong>{overdueCount}</strong> {overdueCount === 1 ? t('com prazo vencido') : t('com prazos vencidos')}</span>{/if}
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
	{#each shownProjects as p (p.id)}
		<div class="proj">
			<ProjectRow
				project={p}
				today={data.today}
				areas={data.areas}
				tags={data.tags}
				coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
			/>
			{#if p.divergentAreas?.length || p.stalled}
				<div class="proj-extra">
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
				</div>
			{/if}
		</div>
	{:else}
		<div class="empty">
			<Icon name="project" size={28} />
			<p>{needle ? t('Nenhum projeto corresponde ao filtro.') : t(copy[2])}</p>
		</div>
	{/each}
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
			searchWithin={t('Buscar em {name}…', { name: t('Últimos 7 dias') })}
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
			searchWithin={t('Buscar em {name}…', { name: t('Próximos 28 dias') })}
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
		{groupBy}
		{limitPerGroup}
		searchWithin={t('Buscar em {name}…', { name: t(copy[0]) })}
		emptyText={t(copy[2])}
	/>
	<!-- Projetos inativos nas fases Depois e Algum dia, como nas páginas das listas. -->
	{#if data.inactiveProjects.length}
		<h3 class="group">{t('Projetos (inativos)')}</h3>
		{#each data.inactiveProjects as p (p.id)}
			<ProjectRow
				project={p}
				today={data.today}
				areas={data.areas}
				tags={data.tags}
				coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
			/>
		{/each}
	{/if}
{/if}

<style>
	.step,
	.muted {
		color: var(--muted);
		font-size: 0.92rem;
	}
	/* Topo da revisão: informações do passo à esquerda, navegação à direita. */
	.topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin-bottom: 0.5rem;
	}
	.meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 0.8rem;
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
		height: 0.45rem;
		appearance: none;
		-webkit-appearance: none;
		border: none;
		border-radius: 999px;
		background: var(--surface-2);
		overflow: hidden;
	}
	/* A cor acompanha o destaque das preferências (ou da área filtrada). */
	progress::-webkit-progress-bar {
		background: var(--surface-2);
		border-radius: 999px;
	}
	progress::-webkit-progress-value {
		background: var(--accent);
		border-radius: 999px;
	}
	progress::-moz-progress-bar {
		background: var(--accent);
		border-radius: 999px;
	}
	.add {
		width: 100%;
		box-sizing: border-box;
	}
	.err {
		color: var(--danger);
		font-size: 0.85rem;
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
	.summary ul {
		list-style: none;
		padding: 0;
	}
	.summary li {
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--border);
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
	/* Etapa atual como subtítulo forte sob o h1 da revisão. */
	.steptitle {
		margin: 0.15rem 0;
		font-size: 1.15rem;
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	.steptitle + .muted {
		margin: 0.1rem 0 1rem;
	}
	/* Navegação no topo, à direita das informações do passo. */
	.nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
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
	/* Fase de projetos: estatísticas + filtro no padrão da página de projetos. */
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem 1rem;
		margin: 1rem 0 0.55rem;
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
	/* Cabeçalho da seção de projetos inativos, no padrão das listas. */
	.group {
		margin: 1.5rem 0 0.5rem;
		font-size: 0.85rem;
		line-height: 1.35;
		text-transform: uppercase;
		letter-spacing: 0.055em;
		color: var(--muted);
	}
	/* Cartão de projeto + rodapé anexado com os ajustes da revisão. */
	.proj {
		margin-bottom: 0.45rem;
	}
	.proj :global(.card) {
		margin-bottom: 0;
	}
	.proj-extra {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		margin-top: -1px;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border);
		border-top: none;
		border-radius: 0 0 10px 10px;
		background: var(--surface);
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
</style>
