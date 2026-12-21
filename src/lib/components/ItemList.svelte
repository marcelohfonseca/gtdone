<script lang="ts">
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import type { Snippet } from 'svelte';
	import type { Project } from '#lib/gtd/projects.ts';
	import { LIST_META, STATE_LISTS, somedayClearNotice } from '#lib/gtd/core.ts';
	import { scheduleBucket } from '#lib/calendar.ts';
	import { DATE_BUCKETS, dateBucketKey } from '#lib/date-buckets.ts';
	import ItemRow from './ItemRow.svelte';
	import DateField from './DateField.svelte';
	import ProjectRow from './ProjectRow.svelte';
	import Icon from './Icon.svelte';
	import { ENERGY_LABEL, TIME_OPTIONS, copyText, itemsAsText, minutesLabel } from '#lib/format.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	type Named = { id: number; name: string; color?: string | null };
	let {
		items,
		today,
		projects,
		areas,
		contacts,
		tags,
		somedayCategories = [],
		weaveProjects = [],
		groupBy = 'none',
		limitPerGroup = 0,
		showArea = true,
		showProject,
		searchWithin,
		rowTrailing,
		weaveTrailing,
		emptyText
	}: {
		items: Item[];
		today: number;
		projects: Named[];
		areas: Named[];
		contacts: Named[];
		tags: Named[];
		// Categorias de Algum dia (para o agrupamento por categoria).
		somedayCategories?: { id: number; name: string }[];
		groupBy?: 'none' | 'project' | 'contact' | 'focus' | 'state' | 'schedule' | 'context' | 'time' | 'energy' | 'area' | 'somedayCategory' | 'completed' | 'trashed' | 'created';
		// Em qualquer agrupamento (exceto 'none'), limita cada grupo até o usuário expandir (0 = sem limite).
		limitPerGroup?: number;
		showArea?: boolean;
		// Chip de projeto na linha: default segue o agrupamento (redundante quando agrupado por projeto).
		showProject?: boolean;
		// Placeholder da busca local (ex.: "Buscar no projeto…"); filtra título e notas no cliente.
		searchWithin?: string;
		// Ação extra no fim de cada linha (ex.: desvincular na página de um objetivo).
		rowTrailing?: Snippet<[Item]>;
		// Ação extra no fim de cada cartão de projeto tecido nos grupos (ex.: Reabrir no Diário).
		weaveTrailing?: Snippet<[Project]>;
		// Projetos someday tecidos nos grupos de Área/Categoria (página Algum dia); `cover` (updated_at) vira ?v= da capa.
		weaveProjects?: (Project & { cover?: number | string | null })[];
		emptyText: string;
	} = $props();

	type Group = { key: string; title: string | null; href: string | null; items: Item[]; projects?: (Project & { cover?: number | string | null })[] };

	const prefs = usePrefs();
	const t = useT();
	let query = $state('');
	// Busca local (quando `searchWithin` vem preenchida): título e notas, em minúsculas.
	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter((i) => i.title.toLowerCase().includes(q) || (i.notes ?? '').toLowerCase().includes(q));
	});

	const groups = $derived.by<Group[]>(() => {
		if (groupBy === 'none') return [{ key: 'all', title: null, href: null, items: filtered }];
		// Diário, Lixeira e Entrada: mesmo balde de datas, na ordem das faixas.
		// O carimbo é completed_at nas conclusões, updated_at na lixeira (o que a
		// purga usa) e created_at na Entrada (idade da captura).
		if (groupBy === 'completed' || groupBy === 'trashed' || groupBy === 'created') {
			const map = new Map<string, Group>();
			const bucketOf = (key: string) => {
				if (!map.has(key)) {
					const meta = DATE_BUCKETS.find((b) => b.key === key)!;
					map.set(key, { key, title: t(meta.label), href: null, items: [], projects: [] });
				}
				return map.get(key)!;
			};
			for (const it of filtered) {
				const stamp =
					groupBy === 'completed' ? it.completedAt : groupBy === 'trashed' ? it.updatedAt : it.createdAt;
				bucketOf(dateBucketKey(stamp, today)).items.push(it);
			}
			for (const wp of weaveProjects) bucketOf(dateBucketKey(wp.completedAt ?? null, today)).projects!.push(wp);
			return DATE_BUCKETS.map((b) => map.get(b.key)).filter((g): g is Group => g != null);
		}
		if (groupBy === 'state') {
			const order = ['next', 'waiting', 'later', 'scheduled', 'someday', 'inbox', 'completed'];
			return order
				.map((st) => ({
					key: st,
					title: st === 'completed' ? t('Concluídas') : st === 'next' ? t('Próximas ações') : t(LIST_META[st as 'inbox'].label),
					href: null,
					items: filtered.filter((i) => i.state === st)
				}))
				.filter((g) => g.items.length > 0);
		}
		if (groupBy === 'schedule') {
			const weekStart = prefs().weekStart === 'sunday' ? 0 : 1;
			const parts: [string, string][] = [
				['thisWeek', t('Esta semana')],
				['nextWeek', t('Próxima semana')],
				['future', t('Datas futuras')]
			];
			return parts
				.map(([key, title]) => ({
					key,
					title,
					href: null,
					items: filtered.filter((i) => scheduleBucket(i.startsAt ?? today, today, weekStart) === key)
				}))
				.filter((g) => g.items.length > 0);
		}
		if (groupBy === 'focus') {
			// Follow-ups de aguardando ganham grupo próprio; estrelados seguem em "Em foco".
			const parts: [string, string, (i: Item) => boolean][] = [
				['auto', t('Vencidas e para hoje'), (i) => !i.starred && i.state !== 'waiting'],
				['waiting', t('Aguardando'), (i) => !i.starred && i.state === 'waiting'],
				['manual', t('Em foco'), (i) => i.starred && i.state !== 'someday'],
				['someday', t('Algum dia — vale revisar'), (i) => i.starred && i.state === 'someday']
			];
			return parts
				.map(([key, title, test]) => ({ key, title, href: null, items: filtered.filter(test) }))
				.filter((g) => g.items.length > 0);
		}
		if (groupBy === 'context' || groupBy === 'time' || groupBy === 'energy') {
			const map = new Map<string, Group>();
			for (const it of filtered) {
				let values: { key: string; title: string }[];
				if (groupBy === 'context') {
					values = it.tags.length
						? it.tags.map((tag) => ({ key: `context:${tag}`, title: tag }))
						: [{ key: 'none', title: t('Sem contexto') }];
				} else if (groupBy === 'time') {
					values = it.minutes == null
						? [{ key: 'none', title: t('Sem estimativa') }]
						: [{ key: `time:${it.minutes}`, title: minutesLabel(it.minutes, prefs().lang) }];
				} else {
					values = it.energy == null
						? [{ key: 'none', title: t('Sem energia') }]
						: [{ key: `energy:${it.energy}`, title: t(ENERGY_LABEL[it.energy]) }];
				}
				for (const { key, title } of values) {
					if (!map.has(key)) map.set(key, { key, title, href: null, items: [] });
					map.get(key)!.items.push(it);
				}
			}
			return [...map.values()].sort((a, b) => {
				if (a.key === 'none') return -1;
				if (b.key === 'none') return 1;
				if (groupBy === 'time') return Number(a.key.slice(5)) - Number(b.key.slice(5));
				if (groupBy === 'energy') {
					const order = ['low', 'medium', 'high'];
					return order.indexOf(a.key.slice(7)) - order.indexOf(b.key.slice(7));
				}
				return a.title!.localeCompare(b.title!);
			});
		}
		if (groupBy === 'area' || groupBy === 'somedayCategory') {
			const byArea = groupBy === 'area';
			const noneKey = byArea ? 'a0' : 'c0';
			const map = new Map<string, Group>();
			const bucket = (id: number | null) => {
				const key = `${byArea ? 'a' : 'c'}${id ?? 0}`;
				if (!map.has(key)) {
					const name = byArea
						? areas.find((a) => a.id === id)?.name
						: somedayCategories.find((c) => c.id === id)?.name;
					map.set(key, {
						key,
						title: name ?? (byArea ? t('Sem área') : t('Sem categoria')),
						href: null,
						items: [],
						projects: []
					});
				}
				return map.get(key)!;
			};
			for (const it of filtered) bucket(byArea ? it.displayAreaId : it.somedayCategoryId).items.push(it);
			// Projetos someday entram nos mesmos grupos (área própria ou categoria), acima das ações.
			for (const wp of weaveProjects) bucket(byArea ? wp.areaId : wp.somedayCategoryId).projects!.push(wp);
			return [...map.values()].sort((a, b) => {
				if (a.key === noneKey) return 1;
				if (b.key === noneKey) return -1;
				return a.title!.localeCompare(b.title!);
			});
		}
		// Projeto/contato é a última ramificação conhecida; valor desconhecido cai
		// na lista plana — nunca num agrupamento errado por engano.
		if (groupBy === 'project' || groupBy === 'contact') {
			const map = new Map<string, Group>();
			for (const it of filtered) {
				const byProject = groupBy === 'project';
				const key = byProject ? `p${it.projectId ?? 0}` : `c${it.contactId ?? 0}`;
				const title = byProject ? it.projectName : it.contactName;
				if (!map.has(key)) {
					map.set(key, {
						key,
						title: title ?? (byProject ? t('Sem projeto') : t('Sem responsável')),
						href: byProject && it.projectId ? `/projects/${it.projectId}` : null,
						items: []
					});
				}
				map.get(key)!.items.push(it);
			}
			// "Sem projeto" e "Sem responsável" fecham a lista; o resto pela ordem de inserção.
			return [...map.values()].sort((a, b) => Number(b.key === 'p0' || b.key === 'c0') - Number(a.key === 'p0' || a.key === 'c0'));
		}
		return [{ key: 'all', title: null, href: null, items: filtered }];
	});

	let copied = $state('');
	let copyOk = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	let error = $state('');
	let selecting = $state(false);
	let selected = $state<number[]>([]);
	let op = $state('complete');
	let arg = $state('next');
	// Texto de data do lote que ainda não valida: Aplicar fica desabilitado
	// (vazio de propósito remove a data — lixo digitado não pode passar).
	let dateBad = $state(false);
	let dragId: number | null = null;
	let expanded = $state<string[]>([]);
	const limitedGrouping = $derived(limitPerGroup > 0 && groupBy !== 'none');
	// Grupos com itens além do limite (os que têm "Mostrar mais") — base do recolher/expandir tudo.
	const overflowKeys = $derived(groups.filter((g) => g.items.length > limitPerGroup).map((g) => g.key));

	function expandAll() {
		expanded = [...new Set([...expanded, ...overflowKeys])];
	}

	function collapseAll() {
		expanded = [];
	}

	function visible(group: Group): Item[] {
		return limitedGrouping && !expanded.includes(group.key) ? group.items.slice(0, limitPerGroup) : group.items;
	}

	async function reorder(ids: number[]) {
		error = (await postAction('reorder', { ids: ids.join(',') })) ?? '';
	}

	async function copy() {
		const chosen = selecting && selected.length ? filtered.filter((i) => selected.includes(i.id)) : filtered;
		const ok = await copyText(itemsAsText(chosen, prefs().dateFormat, prefs().lang));
		copyOk = ok;
		copied = ok ? t('{n} item(ns) copiado(s)', { n: chosen.length }) : t('não foi possível copiar');
		// Cópia seguida cancela o aviso anterior antes de contar os 3 s de novo.
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = ''), 3000);
	}

	function toggle(id: number) {
		selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
	}

	async function applyBulk() {
		// Algum dia zera datas/repetição: avisa uma vez quando algum selecionado tem.
		if (op === 'move' && arg === 'someday') {
			const hit = filtered.find(
				(i) =>
					selected.includes(i.id) &&
					i.state !== 'someday' &&
					(i.dueAt != null || i.startsAt != null || i.recurrence != null)
			);
			const notice = hit ? somedayClearNotice(hit.dueAt, hit.startsAt, hit.recurrence) : '';
			if (notice && !confirm(t(notice))) return;
		}
		// Em lote a celebração é uma só por "Aplicar" — e só se algo de fato fechar.
		const completing =
			op === 'complete' && filtered.some((i) => selected.includes(i.id) && i.state !== 'completed');
		const err = await postAction('bulk', { ids: selected.join(','), op, arg });
		error = err ?? '';
		if (!err) {
			if (completing) celebrate('item');
			selected = [];
			selecting = false;
		}
	}

	function onDrop(group: Group, targetId: number) {
		if (dragId == null || dragId === targetId) return;
		const ids = group.items.map((i) => i.id);
		const from = ids.indexOf(dragId);
		const to = ids.indexOf(targetId);
		dragId = null;
		if (from < 0 || to < 0) return;
		ids.splice(to, 0, ids.splice(from, 1)[0]);
		void reorder(ids);
	}

	function step(group: Group, id: number, dir: -1 | 1) {
		const ids = group.items.map((i) => i.id);
		const i = ids.indexOf(id);
		const j = i + dir;
		if (i < 0 || j < 0 || j >= ids.length) return;
		[ids[i], ids[j]] = [ids[j], ids[i]];
		void reorder(ids);
	}
</script>

{#if error}<p class="error">{t.msg(error)}</p>{/if}
{#if items.length > 0}
	<div class="bulkbar" class:selecting role="toolbar" aria-label={t('Ações da lista')}>
		{#if !selecting}
			{#if searchWithin}
				<label class="within">
					<Icon name="search" size={15} />
					<input
						type="search"
						bind:value={query}
						placeholder={searchWithin}
						aria-label={searchWithin}
						onkeydown={(e) => e.key === 'Escape' && ((query = ''), e.currentTarget.blur())}
					/>
				</label>
			{/if}
			<span class="status muted" role="status">{copied}</span>
			<div class="tools">
				<button class="tool" title={t('Selecionar')} aria-label={t('Selecionar')} onclick={() => (selecting = true)}>
					<Icon name="select" size={16} />
				</button>
				<button class="tool" title={t('Copiar')} aria-label={t('Copiar')} onclick={copy}>
					<Icon name={copied && copyOk ? 'check' : 'copy'} size={16} />
				</button>
				<button class="tool" title={t('Imprimir')} aria-label={t('Imprimir')} onclick={() => window.print()}>
					<Icon name="print" size={16} />
				</button>
				{#if limitedGrouping}
					<button
						class="tool"
						title={t('Recolher todos')}
						aria-label={t('Recolher todos')}
						onclick={collapseAll}
						disabled={expanded.length === 0}
					>
						<Icon name="collapse-all" size={16} />
					</button>
					<button
						class="tool"
						title={t('Expandir todos')}
						aria-label={t('Expandir todos')}
						onclick={expandAll}
						disabled={!overflowKeys.some((k) => !expanded.includes(k))}
					>
						<Icon name="expand-all" size={16} />
					</button>
				{/if}
			</div>
		{:else}
			<button class="tool" title={t('Cancelar seleção')} aria-label={t('Cancelar seleção')} onclick={() => ((selecting = false), (selected = []))}>
				<Icon name="close" size={16} />
			</button>
			<span class="count" role="status">{t('{n} selecionado(s)', { n: selected.length })}</span>
			<button class="ghost small" onclick={() => (selected = selected.length === filtered.length ? [] : filtered.map((i) => i.id))}>
				{selected.length === filtered.length ? t('Nenhum') : t('Todos')}
			</button>
			<select bind:value={op} onchange={() => { arg = op === 'move' ? 'next' : ''; dateBad = false; }} aria-label={t('Operação em lote')}>
				<option value="complete">{t('Concluir')}</option>
				<option value="move">{t('Mover para…')}</option>
				<option value="tag">{t('Definir contexto…')}</option>
				<option value="star">{t('Adicionar ao Foco')}</option>
				<option value="unstar">{t('Remover do Foco')}</option>
				<option value="trash">{t('Excluir')}</option>
				<option value="restore">{t('Restaurar')}</option>
				<option value="due">{t('Definir prazo…')}</option>
				<option value="start">{t('Definir data de início…')}</option>
				<option value="energy">{t('Definir energia…')}</option>
				<option value="minutes">{t('Definir tempo…')}</option>
			</select>
			{#if op === 'move'}
				<select bind:value={arg} aria-label={t('Lista de destino')}>
					{#each STATE_LISTS.filter((s) => s !== 'scheduled') as s (s)}
						<option value={s}>{t(LIST_META[s].label)}</option>
					{/each}
				</select>
			{:else if op === 'due' || op === 'start'}
				<DateField bind:value={arg} bind:invalid={dateBad} label={t('Data')} />
				<span class="muted">{t('(vazio remove a data)')}</span>
			{:else if op === 'energy'}
				<select bind:value={arg} aria-label={t('Energia')}>
					<option value="">{t('Sem energia')}</option>
					<option value="low">{t('Baixa')}</option>
					<option value="medium">{t('Média')}</option>
					<option value="high">{t('Alta')}</option>
				</select>
			{:else if op === 'minutes'}
				<select bind:value={arg} aria-label={t('Tempo')}>
					<option value="">{t('Sem estimativa')}</option>
					{#each TIME_OPTIONS as o (o.value)}<option value={String(o.value)}>{t(o.label)}</option>{/each}
				</select>
			{:else if op === 'tag'}
				<input bind:value={arg} placeholder={t('tag')} aria-label={t('Tag')} />
			{/if}
			<button class="primary small" disabled={selected.length === 0 || ((op === 'due' || op === 'start') && dateBad)} onclick={applyBulk}>{t('Aplicar')}</button>
		{/if}
	</div>
{/if}
{#if filtered.length === 0 && weaveProjects.length === 0}
	<p class="empty">{query.trim() ? t('Nenhuma ação corresponde à busca.') : t(emptyText)}</p>
{/if}
{#each groups as group (group.key)}
	{#if group.title}
		<h3 class="group">
			{#if group.href}<a href={group.href}>{group.title}</a>{:else}{group.title}{/if}
		</h3>
	{/if}
	<div class="list">
		{#if group.projects?.length}
			{#each group.projects as p (p.id)}
				<ProjectRow
					project={p}
					{today}
					{areas}
					{tags}
					coverUrl={p.cover ? `/api/cover/${p.id}?v=${p.cover}` : null}
				>
					{#snippet trailing()}
						{#if weaveTrailing}{@render weaveTrailing(p)}{/if}
					{/snippet}
				</ProjectRow>
			{/each}
		{/if}
		{#each visible(group) as item (item.id)}
			<div
				class="sel"
				role="listitem"
				draggable="true"
				ondragstart={(e) => {
					// Com o editor aberto, seleção de texto no cartão não inicia o arraste da linha.
					if ((e.target as Element).closest('form.editor')) {
						e.preventDefault();
						return;
					}
					dragId = item.id;
					e.dataTransfer?.setData('application/x-gtdone-item', String(item.id));
					// Datas/repetição do item arrastado: o drop na barra lateral usa para
					// o aviso de zeramento ao soltar na lista Algum dia.
					e.dataTransfer?.setData(
						'application/x-gtdone-item-dates',
						JSON.stringify({ d: item.dueAt, s: item.startsAt, r: item.recurrence })
					);
					if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
				}}
				ondragend={() => (dragId = null)}
				ondragover={(e) => e.preventDefault()}
				ondrop={() => onDrop(group, item.id)}
			>
				{#if selecting}
					<input
						type="checkbox"
						class="pick"
						checked={selected.includes(item.id)}
						onchange={() => toggle(item.id)}
						aria-label={t('Selecionar item')}
					/>
				{/if}
				<div class="rowbox">
				<ItemRow
					{item}
					{today}
					{projects}
					{areas}
					{contacts}
					{tags}
					showProject={showProject ?? groupBy !== 'project'}
					showArea={showArea}
					{selecting}
					onmove={(id, dir) => step(group, id, dir)}
				>
					{#snippet trailing()}
						{#if rowTrailing}{@render rowTrailing(item)}{/if}
					{/snippet}
				</ItemRow>
				</div>
			</div>
		{/each}
		{#if limitedGrouping && group.items.length > visible(group).length}
			<button class="ghost more" onclick={() => (expanded = [...expanded, group.key])}>
				{t('Mostrar mais {n} ação(ões)', { n: group.items.length - visible(group).length })}
			</button>
		{:else if limitedGrouping && expanded.includes(group.key) && group.items.length > limitPerGroup}
			<button class="ghost more" onclick={() => (expanded = expanded.filter((k) => k !== group.key))}>
				{t('Mostrar menos')}
			</button>
		{/if}
	</div>
{/each}

<style>
	.more {
		margin: 0.35rem 0 0 1.5rem;
		font-size: 0.85rem;
	}
	.bulkbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		align-items: center;
		justify-content: flex-end;
		margin-bottom: 0.5rem;
		font-size: 0.85rem;
	}
	.status {
		margin-right: 0.35rem;
	}
	/* Busca local em pílula, na linguagem dos controles do cabeçalho; empurra as ferramentas para a direita. */
	.within {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin-right: auto;
		height: calc(2rem + 6px);
		box-sizing: border-box;
		padding: 0 0.15rem 0 0.7rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--muted);
	}
	.within:focus-within {
		border-color: var(--accent);
	}
	.within input {
		width: 12rem;
		max-width: 45vw;
		border: none;
		background: transparent;
		padding: 0.2rem 0;
		font-size: 0.85rem;
		color: var(--text);
	}
	.within input:focus {
		outline: none;
	}
	.within input::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}
	/* Ferramentas agrupadas em pílula (Selecionar, Copiar, Imprimir, Recolher/Expandir todos). */
	.tools {
		display: flex;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
	}
	.tool {
		display: inline-grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		padding: 0;
		background: none;
		border: 0;
		border-radius: 999px;
		color: var(--muted);
		cursor: pointer;
	}
	.tool:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.tool:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.tool:disabled:hover {
		background: none;
		color: var(--muted);
	}
	.tool:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	/* Modo de seleção: barra contextual com as ações em lote, em destaque suave. */
	.bulkbar.selecting {
		justify-content: flex-start;
		gap: 0.5rem;
		padding: 0.35rem 0.5rem;
		background: color-mix(in srgb, var(--accent) 10%, var(--surface));
		border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border));
		border-radius: 0.5rem;
	}
	.count {
		font-weight: 600;
	}
	.small {
		padding: 0.25rem 0.65rem;
		font-size: 0.85rem;
	}
	.bulkbar select,
	.bulkbar input {
		padding: 0.25rem 0.45rem;
		font-size: 0.85rem;
	}
	.bulkbar :global(button.primary:disabled) {
		opacity: 0.5;
		cursor: default;
	}
	.muted {
		color: var(--muted);
	}
	.sel {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	/* Com o editor aberto o cartão é alto: a caixa fica no topo em vez de flutuar no meio. */
	.sel:has(:global(.row.open)) {
		align-items: flex-start;
		padding-top: 0.9rem;
	}
	/* Borda mais clara que a do concluir: é seleção em lote, não a conclusão da ação. */
	.sel input.pick:not(:checked):not(:hover) {
		border-color: color-mix(in srgb, var(--muted) 38%, transparent);
	}
	.rowbox {
		flex: 1;
		min-width: 0;
	}
	.group {
		margin: 1.5rem 0 0.5rem;
		font-size: 0.85rem;
		line-height: 1.35;
		text-transform: uppercase;
		letter-spacing: 0.055em;
		color: var(--muted);
	}
	.group a {
		color: inherit;
		text-decoration: none;
	}
	.empty {
		color: var(--muted);
		padding: 2.5rem 0;
		line-height: 1.5;
		text-align: center;
	}
	.error {
		color: var(--danger);
	}
</style>
