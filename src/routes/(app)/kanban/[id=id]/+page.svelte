<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { goto } from '$app/navigation';
	import { postAction } from '#lib/client/actions.ts';
	import { dueInfo } from '#lib/format.ts';
	import {
		BOARD_SORTS,
		BOARD_STATES,
		BOARD_WIDTHS,
		DEFAULT_BOARD_WIDTH,
		type BoardColumn,
		type BoardSort,
		type BoardWidth
	} from '#lib/gtd/kanban.ts';
	import { somedayClearNotice } from '#lib/gtd/core.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	const prefs = usePrefs();
	let error = $state('');
	let overKey = $state<string | null>(null);
	let overCol = $state(false);
	let overCardId = $state<number | null>(null);

	// Configuração em popup flutuante ancorado ao botão, no padrão do FilterBar:
	// não empurra o quadro, Esc/clique fora fecham, foco volta ao gatilho.
	let settings = $state(false);
	let cfgRoot = $state<HTMLElement>();
	let cfgTrigger = $state<HTMLButtonElement>();
	let cfgPanel = $state<HTMLElement>();

	// Colunas: renomear inline no cabeçalho e adicionar pelo "+" no fim do quadro.
	let renaming = $state<number | null>(null);
	let renameValue = $state('');
	let renameInput = $state<HTMLInputElement>();
	let adding = $state(false);
	let addForm = $state<HTMLFormElement>();
	let newColumn = $state('');
	let newState = $state('');

	// Menu de ordenação da coluna: fixo na tela (escapa do scroll do quadro),
	// no visual dos menus do cabeçalho (role="menu", ✓ na atual).
	let sortMenu = $state<{ key: string; sort: BoardSort; x: number; y: number; trigger: HTMLElement } | null>(null);
	let sortMenuEl = $state<HTMLDivElement>();

	const CARD_DRAG = 'application/x-gtdone-card';
	const COL_DRAG = 'application/x-gtdone-col';

	const board = $derived(data.view.board);
	const columns = $derived(data.view.columns);
	const editable = $derived(board.groupBy === 'state' || board.groupBy === 'custom');
	const STATE_LABEL: Record<string, string> = {
		inbox: 'Entrada',
		next: 'Próximas',
		waiting: 'Aguardando',
		later: 'Depois',
		scheduled: 'Agendadas',
		someday: 'Algum dia',
		completed: 'Concluídas'
	};
	const GROUPINGS = [
		['state', 'Estado (lista GTD)'],
		['project', 'Projeto'],
		['area', 'Área'],
		['custom', 'Colunas personalizadas']
	] as const;
	// Critérios e larguras vêm de kanban.ts (a mesma fonte que valida no servidor);
	// aqui só ficam os rótulos de UI.
	const SORT_LABELS: Record<BoardSort, string> = {
		manual: 'Manual',
		title: 'Nome (A–Z)',
		'created-asc': 'Criação (antigas primeiro)',
		'created-desc': 'Criação (recentes primeiro)',
		due: 'Vencimento (mais próximo primeiro)',
		start: 'Início (mais próximo primeiro)',
		focus: 'Foco',
		'focus-star': 'Foco (estrela apenas)',
		'focus-urgent': 'Foco (estrela e vencidos/vence hoje)'
	};
	const SORT_OPTIONS: [BoardSort, string][] = BOARD_SORTS.map((s) => [s, SORT_LABELS[s]]);
	const WIDTH_LABELS: Record<BoardWidth, string> = { 12: 'Estreita', 16: 'Padrão', 20: 'Larga', 24: 'Muito larga' };
	const WIDTH_OPTIONS: [number, string][] = BOARD_WIDTHS.map((w) => [w, WIDTH_LABELS[w]]);
	const freeStates = $derived(BOARD_STATES.filter((s) => !columns.some((c) => c.key === s)));
	const canAddColumn = $derived(board.groupBy === 'custom' || freeStates.length > 0);

	async function run(name: string, body: Record<string, string | number>) {
		error = (await postAction(name, body)) ?? '';
		return !error;
	}

	// Cartões mudam de coluna por arraste; o menu é o fallback de touch/teclado
	// (HTML5 DnD não existe no celular). Algum dia é sem compromisso atual:
	// confirma o zeramento de datas/repetição.
	function somedayOk(it: Item, col: BoardColumn): boolean {
		if (board.groupBy !== 'state' || col.key !== 'someday' || it.state === 'someday') return true;
		const notice = somedayClearNotice(it.dueAt, it.startsAt, it.recurrence);
		return !notice || confirm(t(notice));
	}

	// Menu "Mover para coluna…" do cartão: mesma action do arraste, fim da coluna.
	let cardMenu = $state<number | null>(null);

	function moveToColumn(it: Item, col: BoardColumn) {
		cardMenu = null;
		if (!somedayOk(it, col)) return;
		void run('boardMove', { boardId: board.id, itemId: it.id, column: col.key, order: '' });
	}

	// Setas do cabeçalho: reordenar coluna sem arraste (touch/teclado).
	function moveColumn(col: BoardColumn, index: number, delta: number) {
		const target = index + delta;
		if (target < 0 || target >= columns.length) return;
		void run('boardColumn', { op: 'move', boardId: board.id, columnId: col.id!, index: target });
	}

	// Soltura de cartão: `target` nulo = vazio da coluna. Em coluna manual o
	// cartão assume a posição do alvo (ou o fim, sem alvo); fora dela, só troca
	// de coluna — a posição segue a da captura até o critério mudar.
	function cardDrop(e: DragEvent, col: BoardColumn, target: Item | null) {
		overKey = null;
		overCardId = null;
		const dt = e.dataTransfer;
		if (!dt || !dt.types.includes(CARD_DRAG)) return;
		const id = Number(dt.getData(CARD_DRAG));
		if (!id || id === target?.id) return;
		const it = columns.flatMap((c) => c.items).find((i) => i.id === id);
		if (!it || !somedayOk(it, col)) return;
		const inCol = col.items.some((i) => i.id === id);
		const manual = col.sort === 'manual';
		if (inCol && !manual) return; // mesma coluna sem reordenação: nada a fazer
		const ids = col.items.map((i) => i.id).filter((x) => x !== id);
		if (manual) {
			const at = target ? ids.indexOf(target.id) : -1;
			ids.splice(at < 0 ? ids.length : at, 0, id);
		}
		void run('boardMove', {
			boardId: board.id,
			itemId: id,
			column: col.key,
			order: manual ? ids.join(',') : ''
		});
	}

	function dropOnCard(e: DragEvent, col: BoardColumn, target: Item) {
		// Arraste de coluna cai na coluna, não no cartão.
		if (!e.dataTransfer || e.dataTransfer.types.includes(COL_DRAG)) return;
		e.stopPropagation();
		cardDrop(e, col, target);
	}

	function drop(e: DragEvent, col: BoardColumn, index: number) {
		overKey = null;
		overCardId = null;
		const dt = e.dataTransfer;
		if (!dt) return;
		// Arraste de coluna (agrupamentos editáveis): assume a posição da coluna de destino.
		if (dt.types.includes(COL_DRAG)) {
			const id = Number(dt.getData(COL_DRAG));
			if (!id || columns[index]?.id === id) return;
			void run('boardColumn', { op: 'move', boardId: board.id, columnId: id, index });
			return;
		}
		cardDrop(e, col, null);
	}

	function closeSettings(restoreFocus = false) {
		settings = false;
		if (restoreFocus) cfgTrigger?.focus();
	}

	function onwindowkeydown(e: KeyboardEvent) {
		if (cardMenu != null && e.key === 'Escape') {
			e.preventDefault();
			cardMenu = null;
			return;
		}
		if (sortMenu && e.key === 'Escape') {
			e.preventDefault();
			const el = sortMenu.trigger;
			sortMenu = null;
			el?.focus();
			return;
		}
		if (settings && e.key === 'Escape') {
			e.preventDefault();
			closeSettings(true);
		}
	}

	function onwindowpointerdown(e: PointerEvent) {
		const target = e.target as HTMLElement;
		// O gatilho .cardmenu-btn cuida do próprio toggle; fora dele e do menu, fecha.
		if (cardMenu != null && !target.closest('.cardmenu, .cardmenu-btn')) cardMenu = null;
		// O gatilho .sortbtn cuida do próprio toggle; fora dele e do menu, fecha.
		if (sortMenu && !target.closest('.sortmenu, .sortbtn')) sortMenu = null;
		if (settings && cfgRoot && !cfgRoot.contains(e.target as Node)) closeSettings();
	}

	$effect(() => {
		if (settings) cfgPanel?.querySelector<HTMLElement>('input, select')?.focus();
	});
	$effect(() => {
		if (renaming != null) renameInput?.select();
	});
	$effect(() => {
		if (adding) addForm?.querySelector<HTMLElement>('select, input')?.focus();
	});
	$effect(() => {
		if (sortMenu) sortMenuEl?.querySelector<HTMLElement>('button')?.focus();
	});

	async function saveBoard(e: SubmitEvent) {
		e.preventDefault();
		const body: Record<string, string> = { id: String(board.id) };
		new FormData(e.currentTarget as HTMLFormElement).forEach((v, k) => (body[k] = String(v)));
		if (await run('updateBoard', body)) closeSettings();
	}

	async function removeBoard() {
		if (!confirm(t('Excluir este quadro? As ações não são apagadas.'))) return;
		if (await run('deleteBoard', { id: board.id })) await goto('/kanban');
	}

	function column(op: string, columnId: number) {
		return run('boardColumn', { op, boardId: board.id, columnId });
	}

	function startRename(id: number, name: string) {
		renaming = id;
		renameValue = name;
	}

	async function saveRename(e: SubmitEvent) {
		e.preventDefault();
		if (renaming == null) return;
		if (await column('rename', renaming)) renaming = null;
	}

	async function addColumn(e: SubmitEvent) {
		e.preventDefault();
		const name = newColumn.trim() || (board.groupBy === 'state' ? STATE_LABEL[newState] : '');
		if (await run('boardColumn', { op: 'add', boardId: board.id, name, stateKey: newState })) {
			newColumn = '';
			newState = '';
			adding = false;
		}
	}

	function openSort(e: MouseEvent, col: BoardColumn) {
		const el = e.currentTarget as HTMLElement;
		const r = el.getBoundingClientRect();
		// Abre para baixo; vira para cima se faltar espaço (menu ≈ 19rem de altura).
		const H = 300;
		const y = r.bottom + 6 + H > window.innerHeight ? Math.max(8, r.top - 6 - H) : r.bottom + 6;
		sortMenu = { key: col.key, sort: col.sort, x: r.left, y, trigger: el };
	}

	async function chooseSort(value: BoardSort) {
		const m = sortMenu;
		if (!m) return;
		sortMenu = null;
		await run('boardSort', { boardId: board.id, column: m.key, sort: value });
	}

	// Limite de WIP aplica ao vivo (como as preferências), campo por campo.
	async function setWip(key: string, value: string) {
		await run('boardWip', { boardId: board.id, column: key, max: value });
	}
</script>

<svelte:window onkeydown={onwindowkeydown} onpointerdown={onwindowpointerdown} />

<svelte:head><title>{board.name} · Kanban · GTDone</title></svelte:head>

<div class="head">
	<h1 class="titled"><Icon name="kanban" size={24} />{board.name}</h1>
	<div class="anchor" bind:this={cfgRoot}>
		<button
			type="button"
			class="ghost trigger"
			class:open={settings}
			bind:this={cfgTrigger}
			aria-expanded={settings}
			onclick={() => (settings = !settings)}
		>
			<Icon name="sliders" size={15} />{t('Configurar')}<Icon name="chevron-down" size={14} />
		</button>
		{#if settings}
			<div class="panel" bind:this={cfgPanel} role="group" aria-label={t('Configurar')}>
				<form onsubmit={saveBoard}>
					<label>{t('Nome')}<input name="name" value={board.name} required /></label>
					<label>
						{t('Agrupar por')}
						<select name="groupBy">
							{#each GROUPINGS as [v, l] (v)}<option value={v} selected={board.groupBy === v}>{t(l)}</option>{/each}
						</select>
					</label>
					<label>
						{t('Apenas o projeto')}
						<select name="projectId">
							<option value="">{t('Todos os projetos')}</option>
							{#each data.projects as p (p.id)}<option value={String(p.id)} selected={board.projectId === p.id}>{p.name}</option>{/each}
						</select>
					</label>
					<label>
						{t('Largura da coluna')}
						<select name="columnWidth">
							{#each WIDTH_OPTIONS as [v, l] (v)}<option value={v} selected={(board.columnWidth ?? DEFAULT_BOARD_WIDTH) === v}>{t(l)} ({v}rem)</option>{/each}
						</select>
					</label>
					<p class="hint">{t('Trocar o agrupamento recria as colunas.')}</p>
					<div class="actions">
						<button type="submit">{t('Salvar')}</button>
						<button type="button" class="ghost danger" onclick={removeBoard}>{t('Excluir quadro')}</button>
					</div>
				</form>
				{#if columns.length}
					<section class="wip">
						<h4>{t('Limite de WIP')}</h4>
						<p class="hint">{t('Aplicado a uma ou mais colunas; a coluna destaca quando o volume atinge o limite.')}</p>
						<ul>
							{#each columns as col (col.key)}
								<li>
									<span class="wipname" title={col.name}>{col.name}</span>
									<input
										type="number"
										min="0"
										max="999"
										inputmode="numeric"
										value={col.maxItems ?? ''}
										placeholder={t('Sem limite')}
										aria-label={t('Limite de {name}', { name: col.name })}
										onchange={(e) => setWip(col.key, e.currentTarget.value)}
									/>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
			</div>
		{/if}
	</div>
</div>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<div class="board" role="list" style:--col-w="{board.columnWidth ?? DEFAULT_BOARD_WIDTH}rem">
	{#each columns as col, i (col.key)}
		{@const wipOver = col.maxItems != null && col.items.length >= col.maxItems}
		<section
			class="col"
			class:dragable={col.editable}
			class:wipover={wipOver}
			class:over={overKey === col.key && !overCol}
			class:overcol={overKey === col.key && overCol}
			role="listitem"
			aria-label={col.name}
			draggable={col.editable && renaming === null ? 'true' : undefined}
			ondragstart={(e) => {
				if (!col.editable || renaming != null) {
					e.preventDefault();
					return;
				}
				// Arraste que nasce num cartão segue sendo de cartão; controles não arrastam a coluna.
				const src = e.target as Element;
				if (src.closest('.card')) return;
				if (src.closest('button, input, select')) {
					e.preventDefault();
					return;
				}
				e.dataTransfer?.setData(COL_DRAG, String(col.id));
				if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
			}}
			ondragover={(e) => {
				e.preventDefault();
				overCol = e.dataTransfer?.types.includes(COL_DRAG) ?? false;
				overKey = col.key;
			}}
			ondragleave={() => (overKey = null)}
			ondrop={(e) => drop(e, col, i)}
		>
			<header class="colhead">
				{#if renaming === col.id}
					<form class="rename" onsubmit={saveRename}>
						<input
							bind:value={renameValue}
							bind:this={renameInput}
							aria-label={t('Nome da coluna')}
							onkeydown={(e) => {
								if (e.key === 'Escape') {
									e.preventDefault();
									renaming = null;
								}
							}}
							required
						/>
						<button type="submit" class="tool" aria-label={t('Salvar')}><Icon name="check" size={14} /></button>
						<button type="button" class="tool" aria-label={t('Cancelar')} onclick={() => (renaming = null)}><Icon name="close" size={14} /></button>
					</form>
				{:else}
					<h3>{col.name}</h3>
					{#if col.editable}
						<div class="coltools">
							<button type="button" class="tool" aria-label={t('Mover coluna para a esquerda')} disabled={i === 0} onclick={() => moveColumn(col, i, -1)}><Icon name="arrow-left" size={14} /></button>
							<button type="button" class="tool" aria-label={t('Mover coluna para a direita')} disabled={i === columns.length - 1} onclick={() => moveColumn(col, i, 1)}><Icon name="arrow-right" size={14} /></button>
							<button type="button" class="tool" aria-label={t('Remover coluna')} onclick={() => column('remove', col.id!)}><Icon name="close" size={14} /></button>
							<button type="button" class="tool" aria-label={t('Renomear coluna')} onclick={() => startRename(col.id!, col.name)}><Icon name="edit" size={14} /></button>
						</div>
					{/if}
					<button
						type="button"
						class="tool sortbtn"
						class:active={col.sort !== 'manual'}
						aria-label={t('Ordenar')}
						aria-haspopup="menu"
						aria-expanded={sortMenu?.key === col.key}
						onclick={(e) => {
							if (sortMenu?.key === col.key) sortMenu = null;
							else openSort(e, col);
						}}
					>
						<Icon name="sort" size={14} />
					</button>
					<span class="badge" class:over={wipOver}>
						{col.maxItems != null ? `${col.items.length}/${col.maxItems}` : col.items.length}
					</span>
				{/if}
			</header>
			{#each col.items as item (item.id)}
				{@const due = dueInfo(item.dueAt, data.today, {
					format: prefs().dateFormat,
					absolute: prefs().dueDisplay === 'absolute',
					lang: prefs().lang
				})}
				<article
					class="card"
					class:done={item.state === 'completed'}
					class:starred={item.starred}
					class:late={due != null && due.late && item.state !== 'completed'}
					class:dropcard={overCardId === item.id}
					draggable="true"
					title={t('Arraste para mover')}
					ondragstart={(e) => e.dataTransfer?.setData(CARD_DRAG, String(item.id))}
					ondragover={(e) => {
						// Só arraste de cartão: o de coluna continua caindo na coluna.
						if (!e.dataTransfer?.types.includes(CARD_DRAG)) return;
						e.preventDefault();
						e.stopPropagation();
						overCardId = item.id;
					}}
					ondragleave={() => (overCardId = null)}
					ondrop={(e) => dropOnCard(e, col, item)}
				>
					<span class="title">{item.title}</span>
					{#if (item.projectName && !board.projectId && board.groupBy !== 'project') || due || item.tags.length}
						<span class="meta">
							{#if item.projectName && !board.projectId && board.groupBy !== 'project'}<span class="chip">{item.projectName}</span>{/if}
							{#if due}<span class="chip" class:late={due.late} title={t('Prazo')}>{due.text}</span>{/if}
							{#each item.tags as tg (tg)}<span class="chip">#{tg}</span>{/each}
						</span>
					{/if}
					{#if columns.length > 1}
						<div class="cardtools">
							<button
								type="button"
								class="tool cardmenu-btn"
								aria-label={t('Mais ações')}
								aria-haspopup="menu"
								aria-expanded={cardMenu === item.id}
								onclick={(e) => {
									e.stopPropagation();
									cardMenu = cardMenu === item.id ? null : item.id;
								}}
							><Icon name="chevron-down" size={13} /></button>
							{#if cardMenu === item.id}
								<div class="cardmenu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
									{#each columns.filter((c) => c.key !== col.key) as target (target.key)}
										<button role="menuitem" onclick={() => moveToColumn(item, target)}>
											{t('Mover para {column}', { column: target.name })}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				</article>
			{/each}
		</section>
	{:else}
		{#if !editable}<p class="muted" role="listitem">{t('Este quadro não tem colunas.')}</p>{/if}
	{/each}
	{#if editable && canAddColumn}
		<section class="addcol" role="listitem">
			{#if adding}
				<form class="addform" bind:this={addForm} onsubmit={addColumn}>
					{#if board.groupBy === 'state'}
						<select bind:value={newState} aria-label={t('Estado')} required>
							<option value="">{t('Estado…')}</option>
							{#each freeStates as s (s)}<option value={s}>{t(STATE_LABEL[s])}</option>{/each}
						</select>
					{/if}
					<input bind:value={newColumn} placeholder={t('Nome da nova coluna')} aria-label={t('Nome da nova coluna')} required={board.groupBy === 'custom'} />
					<div class="addrow">
						<button type="submit">{t('Adicionar coluna')}</button>
						<button type="button" class="tool" aria-label={t('Cancelar')} onclick={() => (adding = false)}><Icon name="close" size={14} /></button>
					</div>
				</form>
			{:else}
				<button type="button" class="addbtn" onclick={() => (adding = true)}>
					<Icon name="plus" size={16} />{t('Adicionar coluna')}
				</button>
			{/if}
		</section>
	{/if}
</div>

{#if sortMenu}
	{@const m = sortMenu}
	<div
		class="sortmenu"
		bind:this={sortMenuEl}
		role="menu"
		aria-label={t('Ordenar')}
		style:left="{m.x}px"
		style:top="{m.y}px"
		tabindex="-1"
		onkeydown={onMenuKeydown}
	>
		<span class="menu-title">{t('Ordenar')}</span>
		{#each SORT_OPTIONS as [value, label] (value)}
			<button type="button" role="menuitem" class:on={m.sort === value} onclick={() => chooseSort(value)}>
				<span>{t(label)}</span>
				{#if m.sort === value}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
		{/each}
	</div>
{/if}

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.75rem;
	}
	.head h1 {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		margin: 0;
		font-size: 1.5rem;
		min-width: 0;
	}

	/* Popup de configuração: a mesma âncora/painel do FilterBar, abrindo para a esquerda. */
	.anchor {
		position: relative;
	}
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.trigger :global(svg:last-child) {
		transition: transform 0.12s ease;
	}
	.trigger.open :global(svg:last-child) {
		transform: rotate(180deg);
	}
	.panel {
		position: absolute;
		z-index: 30;
		top: calc(100% + 4px);
		right: 0;
		box-sizing: border-box;
		width: min(22rem, calc(100vw - 2rem));
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding: 0.8rem;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		box-shadow: 0 10px 28px rgb(0 0 0 / 0.28);
		color: var(--text);
		animation: panel-in 0.12s ease-out;
	}
	@keyframes panel-in {
		from {
			opacity: 0;
			transform: translateY(-2px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel,
		.trigger :global(svg:last-child) {
			animation: none;
			transition: none;
		}
	}
	.panel form {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.panel label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.panel input,
	.panel select {
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.3rem 0.45rem;
		font-size: 0.85rem;
	}
	.hint {
		margin: 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.actions {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border);
	}
	/* Ação destrutiva: destaque como o "Excluir" da página de objetivo. */
	.danger {
		color: var(--danger);
		border-color: color-mix(in srgb, var(--danger) 40%, var(--border));
	}
	.danger:hover {
		background: color-mix(in srgb, var(--danger) 10%, transparent);
	}
	/* Limite de WIP: campo por coluna, aplicado ao vivo. */
	.wip {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border);
	}
	.wip h4 {
		margin: 0;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.wip ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.wip li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.wipname {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.85rem;
	}
	.wip input {
		width: 5.5rem;
		text-align: right;
		padding: 0.25rem 0.4rem;
		font-size: 0.85rem;
	}

	.board {
		display: flex;
		gap: 0.75rem;
		overflow-x: auto;
		/* A barra horizontal fecha a página: o quadro ocupa a altura restante da
		   tela e colunas longas rolam por dentro — a barra fica sempre à mão. */
		align-items: stretch;
		min-height: max(24rem, calc(100vh - 10.5rem));
		padding-bottom: 1rem;
	}
	.col {
		flex: 0 0 var(--col-w, 16rem);
		background: var(--surface-2);
		border-radius: 10px;
		padding: 0.5rem;
		min-height: 6rem;
		max-height: max(24rem, calc(100vh - 11rem));
		overflow-y: auto;
		scrollbar-width: thin;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	/* Alerta de WIP: coluna no limite ganha tinta suave de perigo. */
	.col.wipover {
		background: color-mix(in srgb, var(--danger) 7%, var(--surface-2));
	}
	/* Cartão chegando: contorno tracejado; coluna chegando: contorno cheio. */
	.col.over {
		outline: 2px dashed var(--accent);
	}
	.col.overcol {
		outline: 2px solid var(--accent);
	}
	.colhead {
		/* Cabeçalho full-bleed e preso ao topo da coluna: cobre os cartões ao rolar. */
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--surface-2);
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0 -0.5rem 0.4rem;
		padding: 0.7rem 0.7rem 0.2rem;
		min-height: 1.7rem;
	}
	/* Coluna editável é arrastável para reordenar (fora dos cartões e controles). */
	.col.dragable {
		cursor: grab;
	}
	.col.dragable:active {
		cursor: grabbing;
	}
	.col.dragable h3 {
		user-select: none;
		-webkit-user-select: none;
	}
	/* Título da coluna na linguagem dos grupos de lista (ItemList .group/.sect). */
	.colhead h3 {
		margin: 0;
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.8rem;
		line-height: 1.35;
		text-transform: uppercase;
		letter-spacing: 0.055em;
		color: var(--muted);
	}
	/* Selo de volume alinhado à direita, fechando o cabeçalho; com limite de
	   WIP vira "n/limite" e acende ao atingir o máximo. */
	.badge {
		flex: none;
		min-width: 1.15rem;
		padding: 0 0.3rem;
		border-radius: 1rem;
		background: var(--surface);
		color: var(--muted);
		font-size: 0.72rem;
		line-height: 1.15rem;
		text-align: center;
	}
	.badge.over {
		background: color-mix(in srgb, var(--danger) 14%, var(--surface));
		color: var(--danger);
		font-weight: 600;
	}
	/* Ferramentas da coluna aparecem no hover/foco (touch as mantém visíveis). */
	.coltools {
		display: flex;
		gap: 1px;
		opacity: 0;
		transition: opacity 0.12s ease;
	}
	.colhead:hover .coltools,
	.colhead:focus-within .coltools {
		opacity: 1;
	}
	@media (hover: none) {
		.coltools {
			opacity: 1;
		}
	}
	.tool {
		display: inline-grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		padding: 0;
		background: none;
		border: 0;
		border-radius: 999px;
		color: var(--muted);
		cursor: pointer;
	}
	.tool:hover {
		background: var(--surface);
		color: var(--text);
	}
	.tool:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	/* Ordenação no mesmo esquema das ferramentas: só no hover/foco — mas fica
	   visível (e acesa) enquanto a coluna tiver critério próprio. */
	.sortbtn {
		opacity: 0;
		transition: opacity 0.12s ease;
	}
	.colhead:hover .sortbtn,
	.colhead:focus-within .sortbtn {
		opacity: 1;
	}
	.sortbtn.active {
		opacity: 1;
	}
	@media (hover: none) {
		.sortbtn {
			opacity: 1;
		}
	}
	/* Critério de ordenação em uso: o ícone acende no destaque. */
	.sortbtn.active {
		color: var(--accent);
	}
	.sortbtn.active:hover {
		color: var(--accent);
	}
	.rename {
		display: flex;
		flex: 1;
		min-width: 0;
		gap: 0.25rem;
		align-items: center;
	}
	.rename input {
		flex: 1;
		min-width: 0;
		padding: 0.2rem 0.35rem;
		font-size: 0.8rem;
	}

	.card {
		position: relative;
		background: var(--surface);
		border: 1px solid var(--border);
		/* Linhas e cartões compartilham 10px: a faixa curva igual nos dois. */
		border-radius: 10px;
		padding: 0.5rem 0.6rem;
		cursor: grab;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		user-select: none;
		-webkit-user-select: none;
	}
	/* Menu "Mover para coluna…" do cartão: sempre visível em touch, hover no resto. */
	.cardtools {
		position: absolute;
		top: 0.2rem;
		right: 0.2rem;
		display: flex;
	}
	.cardtools .tool {
		opacity: 0;
		transition: opacity 0.12s ease;
	}
	.card:hover .cardtools .tool,
	.card:focus-within .cardtools .tool {
		opacity: 1;
	}
	@media (hover: none) {
		.cardtools .tool {
			opacity: 1;
		}
	}
	.cardmenu {
		position: absolute;
		top: 1.9rem;
		right: 0.2rem;
		z-index: 30;
		min-width: 14rem;
		max-height: 60vh;
		overflow: auto;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 0.3rem;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.3);
	}
	.cardmenu button {
		text-align: left;
		background: none;
		border: 0;
		border-radius: 6px;
		padding: 0.4rem 0.55rem;
		color: var(--text);
		cursor: pointer;
	}
	.cardmenu button:hover {
		background: var(--bg);
	}
	.card:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.card:active {
		cursor: grabbing;
	}
	/* Cartão-alvo de reordenação: contorno cheio no destaque. */
	.card.dropcard {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	/* Foco (estrelado): borda na cor da estrela; vencido: borda de perigo. */
	.card.starred,
	.card.starred:hover {
		border-color: var(--star);
	}
	.card.late,
	.card.late:hover {
		border-color: var(--danger);
	}
	.card.done .title {
		text-decoration: line-through;
		color: var(--muted);
	}
	.title {
		font-size: 0.85rem;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		gap: 0.3rem;
		flex-wrap: wrap;
	}
	.chip {
		font-size: 0.75rem;
		background: var(--surface-2);
		border-radius: 999px;
		padding: 0.1rem 0.5rem;
		color: var(--muted);
	}
	.chip.late {
		color: var(--danger);
	}

	/* Coluna de adição no fim do quadro: contorno tracejado discreto. */
	.addcol {
		flex: 0 0 var(--col-w, 16rem);
		border: 1px dashed var(--border);
		border-radius: 10px;
		padding: 0.5rem;
		min-height: 6rem;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.addbtn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		width: 100%;
		box-sizing: border-box;
		padding: 0.45rem 0;
		background: none;
		border: 0;
		border-radius: 8px;
		color: var(--muted);
		font-size: 0.85rem;
		cursor: pointer;
	}
	.addbtn:hover {
		color: var(--text);
		background: color-mix(in srgb, var(--surface) 70%, transparent);
	}
	.addform {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.addform select,
	.addform input {
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.3rem 0.45rem;
		font-size: 0.85rem;
	}
	.addrow {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
	}

	/* Menu de ordenação: fixo na tela para escapar do scroll horizontal do
	   quadro, com o visual dos menus do cabeçalho (MenuSelect). */
	.sortmenu {
		position: fixed;
		z-index: 40;
		min-width: 14rem;
		max-height: 19rem;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		padding: 0.25rem 0;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
		animation: panel-in 0.12s ease-out;
	}
	.menu-title {
		padding: 0.35rem 0.9rem;
		font-size: 0.8rem;
		color: var(--muted);
		font-style: italic;
	}
	.sortmenu button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		background: none;
		border: none;
		color: var(--text);
		padding: 0.45rem 0.9rem;
		cursor: pointer;
		text-align: left;
		width: 100%;
		box-sizing: border-box;
		line-height: 1.4;
		font-size: 0.85rem;
	}
	.sortmenu button:hover {
		background: var(--surface-2);
	}
	.sortmenu button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.chk {
		color: var(--accent);
	}

	.muted {
		color: var(--muted);
	}
	.error {
		color: var(--danger);
	}

	@media print {
		.anchor,
		.sortbtn,
		.coltools,
		.addcol,
		.sortmenu {
			display: none;
		}
	}
</style>
