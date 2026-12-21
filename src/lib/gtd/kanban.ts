import type { DatabaseSync } from 'node:sqlite';
import { GtdError } from './core.ts';
import {
	completeItem,
	getItem,
	listBoardItems,
	moveItem,
	projectAreaId,
	reorderItems,
	tx,
	updateItem,
	type Item,
	type ViewFilter
} from './items.ts';

export const BOARD_GROUPINGS = ['state', 'project', 'area', 'custom'] as const;
export type BoardGrouping = (typeof BOARD_GROUPINGS)[number];

// Estados que podem virar coluna. "Agendadas" ficou de fora: mover para lá
// exige uma data de início que o arraste não pergunta (o editor da ação define).
export const BOARD_STATES = ['inbox', 'next', 'waiting', 'later', 'someday', 'completed'] as const;

// Critérios de ordenação dentro da coluna: "manual" é a ordem de captura
// (posição); "due"/"start" põem a data mais próxima primeiro (sem data no fim);
// os três "focus" sobem para o topo os itens da seleção da página Foco.
export const BOARD_SORTS = [
	'manual',
	'title',
	'created-asc',
	'created-desc',
	'due',
	'start',
	'focus',
	'focus-star',
	'focus-urgent'
] as const;
export type BoardSort = (typeof BOARD_SORTS)[number];

// Larguras de coluna (em rem) escolhíveis no Configurar; NULL = DEFAULT_WIDTH.
export const BOARD_WIDTHS = [12, 16, 20, 24] as const;
export const DEFAULT_BOARD_WIDTH = 16;
export type BoardWidth = (typeof BOARD_WIDTHS)[number];
export const DEFAULT_STATE_COLUMNS: [string, string][] = [
	['inbox', 'Entrada'],
	['next', 'Próximas'],
	['waiting', 'Aguardando'],
	['later', 'Depois'],
	['someday', 'Algum dia'],
	['completed', 'Concluídas']
];
const DEFAULT_CUSTOM_COLUMNS = ['A fazer', 'Fazendo', 'Feito'];
const NONE = 'none';

export type Board = {
	id: number;
	name: string;
	groupBy: BoardGrouping;
	projectId: number | null;
	/** Largura das colunas em rem (null = padrão de 16). */
	columnWidth: number | null;
};

export type BoardColumn = {
	// Identifica a coluna na movimentação: estado, id de projeto/área, "none" ou id da coluna personalizada.
	key: string;
	// Id da linha em board_columns (só colunas de estado e personalizadas).
	id: number | null;
	name: string;
	// Só colunas de estado e personalizadas são editáveis.
	editable: boolean;
	// Critério de ordenação aplicado aos itens da coluna (padrão: manual).
	sort: BoardSort;
	// Limite de WIP da coluna: máximo de itens antes de destacar (null = sem limite).
	maxItems: number | null;
	items: Item[];
};

export type BoardView = { board: Board; columns: BoardColumn[] };

function mapBoard(r: Record<string, unknown>): Board {
	return {
		id: Number(r.id),
		name: String(r.name),
		groupBy: String(r.group_by) as BoardGrouping,
		projectId: r.project_id == null ? null : Number(r.project_id),
		columnWidth: r.column_width == null ? null : Number(r.column_width)
	};
}

function cleanName(v: unknown): string {
	const n = String(v ?? '').trim();
	if (!n) throw new GtdError('informe um nome');
	if (n.length > 100) throw new GtdError('nome muito longo');
	return n;
}

export function listBoards(db: DatabaseSync): Board[] {
	return db.prepare('SELECT * FROM boards ORDER BY position, id').all().map(mapBoard);
}

export function getBoard(db: DatabaseSync, id: number): Board {
	const r = db.prepare('SELECT * FROM boards WHERE id = ?').get(id);
	if (!r) throw new GtdError('quadro não encontrado', 404);
	return mapBoard(r);
}

function checkProject(db: DatabaseSync, projectId: number | null) {
	if (projectId != null && !db.prepare('SELECT 1 FROM projects WHERE id = ?').get(projectId)) {
		throw new GtdError('projeto não encontrado', 404);
	}
}

function checkGrouping(v: unknown): BoardGrouping {
	if (!(BOARD_GROUPINGS as readonly string[]).includes(String(v))) throw new GtdError('agrupamento inválido');
	return String(v) as BoardGrouping;
}

function seedColumns(db: DatabaseSync, boardId: number, groupBy: BoardGrouping) {
	const ins = db.prepare('INSERT INTO board_columns (board_id, name, state_key, position) VALUES (?, ?, ?, ?)');
	if (groupBy === 'state') DEFAULT_STATE_COLUMNS.forEach(([k, n], i) => ins.run(boardId, n, k, i));
	else if (groupBy === 'custom') DEFAULT_CUSTOM_COLUMNS.forEach((n, i) => ins.run(boardId, n, null, i));
}

export function createBoard(
	db: DatabaseSync,
	input: { name: unknown; groupBy?: unknown; projectId?: number | null }
): number {
	return tx(db, () => {
		const groupBy = checkGrouping(input.groupBy ?? 'state');
		const projectId = input.projectId ?? null;
		checkProject(db, projectId);
		const now = Date.now();
		const pos = Number(db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM boards').get()?.p ?? 0);
		const id = Number(
			db
				.prepare('INSERT INTO boards (name, group_by, project_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
				.run(cleanName(input.name), groupBy, projectId, pos, now, now).lastInsertRowid
		);
		seedColumns(db, id, groupBy);
		return id;
	});
}

function cleanColumnWidth(v: unknown): number | null {
	if (v == null || String(v).trim() === '') return null;
	const n = Number(v);
	if (!(BOARD_WIDTHS as readonly number[]).includes(n)) throw new GtdError('largura inválida');
	return n as BoardWidth;
}

// Trocar o agrupamento recria as colunas (e descarta a distribuição manual dos cartões).
export function updateBoard(
	db: DatabaseSync,
	id: number,
	input: { name?: unknown; groupBy?: unknown; projectId?: number | null; columnWidth?: unknown }
): void {
	tx(db, () => {
		const cur = getBoard(db, id);
		const groupBy = input.groupBy === undefined ? cur.groupBy : checkGrouping(input.groupBy);
		const projectId = input.projectId === undefined ? cur.projectId : input.projectId;
		const columnWidth =
			input.columnWidth === undefined ? cur.columnWidth : cleanColumnWidth(input.columnWidth);
		checkProject(db, projectId);
		db.prepare('UPDATE boards SET name = ?, group_by = ?, project_id = ?, column_width = ?, updated_at = ? WHERE id = ?').run(
			input.name === undefined ? cur.name : cleanName(input.name),
			groupBy,
			projectId,
			columnWidth,
			Date.now(),
			id
		);
		if (groupBy !== cur.groupBy) {
			db.prepare('DELETE FROM board_columns WHERE board_id = ?').run(id);
			seedColumns(db, id, groupBy);
		}
	});
}

export function deleteBoard(db: DatabaseSync, id: number): void {
	getBoard(db, id);
	db.prepare('DELETE FROM boards WHERE id = ?').run(id);
}

function assertColumnsEditable(board: Board) {
	if (board.groupBy !== 'state' && board.groupBy !== 'custom') {
		throw new GtdError('as colunas deste agrupamento são automáticas');
	}
}

function columnOf(db: DatabaseSync, boardId: number, columnId: number) {
	const r = db.prepare('SELECT * FROM board_columns WHERE id = ? AND board_id = ?').get(columnId, boardId);
	if (!r) throw new GtdError('coluna não encontrada', 404);
	return r;
}

export function addColumn(db: DatabaseSync, boardId: number, name: unknown, stateKey?: unknown): number {
	const board = getBoard(db, boardId);
	assertColumnsEditable(board);
	let key: string | null = null;
	if (board.groupBy === 'state') {
		key = String(stateKey ?? '');
		if (!(BOARD_STATES as readonly string[]).includes(key)) throw new GtdError('estado inválido');
		if (db.prepare('SELECT 1 FROM board_columns WHERE board_id = ? AND state_key = ?').get(boardId, key)) {
			throw new GtdError('já existe uma coluna para esse estado');
		}
	}
	const pos = Number(
		db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM board_columns WHERE board_id = ?').get(boardId)?.p ?? 0
	);
	return Number(
		db
			.prepare('INSERT INTO board_columns (board_id, name, state_key, position) VALUES (?, ?, ?, ?)')
			.run(boardId, cleanName(name), key, pos).lastInsertRowid
	);
}

export function renameColumn(db: DatabaseSync, boardId: number, columnId: number, name: unknown): void {
	columnOf(db, boardId, columnId);
	db.prepare('UPDATE board_columns SET name = ? WHERE id = ?').run(cleanName(name), columnId);
}

export function removeColumn(db: DatabaseSync, boardId: number, columnId: number): void {
	columnOf(db, boardId, columnId);
	db.prepare('DELETE FROM board_columns WHERE id = ?').run(columnId);
}

// Seleção da página Foco, espelhada do where de listItems('focus'): estrelas,
// vencidas, próximas ações com prazo hoje e aguardando a acompanhar.
const inFocus = (i: Item, today: number): boolean =>
	i.starred ||
	(i.dueAt != null && i.dueAt < today) ||
	(i.state === 'next' && i.dueAt === today) ||
	(i.state === 'waiting' && i.startsAt != null && i.startsAt <= today);

// Ordena os itens da coluna pelo critério escolhido. Pura: devolve nova lista
// (exceto no "manual", que já vem na ordem de posição da consulta). Os critérios
// "focus" são partições estáveis: os itens selecionados sobem para o topo e cada
// grupo preserva a ordem que tinha.
export function sortBoardItems(items: Item[], sort: BoardSort, today: number): Item[] {
	const byDate = (pick: (i: Item) => number | null) =>
		[...items].sort((a, b) => {
			const da = pick(a);
			const db = pick(b);
			if (da == null && db == null) return a.id - b.id;
			if (da == null) return 1; // sem data vai para o fim
			if (db == null) return -1;
			return da - db || a.id - b.id;
		});
	const focusFirst = (pred: (i: Item) => boolean): Item[] => {
		const hot: Item[] = [];
		const rest: Item[] = [];
		for (const i of items) (pred(i) ? hot : rest).push(i);
		return [...hot, ...rest];
	};
	switch (sort) {
		case 'title':
			return [...items].sort((a, b) => a.title.localeCompare(b.title) || a.id - b.id);
		case 'created-asc':
			return [...items].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
		case 'created-desc':
			return [...items].sort((a, b) => b.createdAt - a.createdAt || a.id - b.id);
		case 'due':
			return byDate((i) => i.dueAt);
		case 'start':
			return byDate((i) => i.startsAt);
		case 'focus':
			return focusFirst((i) => inFocus(i, today));
		case 'focus-star':
			return focusFirst((i) => i.starred);
		case 'focus-urgent':
			return focusFirst((i) => i.starred || (i.dueAt != null && i.dueAt <= today));
		default:
			return items;
	}
}

// Preferências por coluna do quadro (ordenação e limite de WIP); chaves
// desconhecidas entram sem configuração (manual, sem limite).
export type ColumnPref = { sort: BoardSort; maxItems: number | null };

export function columnPrefs(db: DatabaseSync, boardId: number): Map<string, ColumnPref> {
	const out = new Map<string, ColumnPref>();
	for (const r of db
		.prepare('SELECT column_key, sort, max_items FROM board_column_prefs WHERE board_id = ?')
		.all(boardId) as Record<string, unknown>[]) {
		const sort = String(r.sort);
		if ((BOARD_SORTS as readonly string[]).includes(sort)) {
			out.set(String(r.column_key), {
				sort: sort as BoardSort,
				maxItems: r.max_items == null ? null : Number(r.max_items)
			});
		}
	}
	return out;
}

// A chave precisa casar com uma coluna real do agrupamento (estado, coluna
// personalizada, projeto/área ou "none") para não guardar lixo.
function assertColumnKey(db: DatabaseSync, board: Board, key: string): void {
	if (board.groupBy === 'state') {
		const ok =
			(BOARD_STATES as readonly string[]).includes(key) ||
			// Colunas legadas (ex.: "Agendadas" de quadros antigos) continuam válidas.
			db.prepare('SELECT 1 FROM board_columns WHERE board_id = ? AND state_key = ?').get(board.id, key) != null;
		if (!ok) throw new GtdError('coluna inválida');
	} else if (board.groupBy === 'custom') {
		if (!/^[1-9]\d*$/.test(key)) throw new GtdError('coluna inválida');
		columnOf(db, board.id, Number(key)); // lança "coluna não encontrada"
	} else if (board.groupBy === 'project') {
		if (key !== NONE && (!/^[1-9]\d*$/.test(key) || !db.prepare('SELECT 1 FROM projects WHERE id = ?').get(Number(key))))
			throw new GtdError('coluna inválida');
	} else if (key !== NONE && (!/^[1-9]\d*$/.test(key) || !db.prepare('SELECT 1 FROM areas WHERE id = ?').get(Number(key)))) {
		throw new GtdError('coluna inválida');
	}
}

export function setColumnSort(db: DatabaseSync, boardId: number, columnKey: string, sort: unknown): void {
	const board = getBoard(db, boardId);
	const key = String(columnKey ?? '').trim();
	if (!key) throw new GtdError('coluna inválida');
	if (!(BOARD_SORTS as readonly string[]).includes(String(sort))) throw new GtdError('ordenação inválida');
	assertColumnKey(db, board, key);
	db.prepare(
		`INSERT INTO board_column_prefs (board_id, column_key, sort) VALUES (?, ?, ?)
		ON CONFLICT(board_id, column_key) DO UPDATE SET sort = excluded.sort`
	).run(boardId, key, String(sort));
}

// Limite de WIP da coluna: máximo de itens em andamento. Vazio ou 0 remove o
// limite (a coluna deixa de destacar); 1–999 é o máximo aceito.
export function setColumnLimit(db: DatabaseSync, boardId: number, columnKey: string, max: unknown): void {
	const board = getBoard(db, boardId);
	const key = String(columnKey ?? '').trim();
	if (!key) throw new GtdError('coluna inválida');
	const raw = String(max ?? '').trim();
	const limit = raw === '' || raw === '0' ? null : Number(raw);
	if (limit != null && (!Number.isInteger(limit) || limit < 1 || limit > 999)) throw new GtdError('limite inválido');
	assertColumnKey(db, board, key);
	db.prepare(
		`INSERT INTO board_column_prefs (board_id, column_key, sort, max_items) VALUES (?, ?, 'manual', ?)
		ON CONFLICT(board_id, column_key) DO UPDATE SET max_items = excluded.max_items`
	).run(boardId, key, limit);
}

// Reposiciona a coluna arrastada: a lista reordena e as posições são redistribuídas.
export function moveColumnTo(db: DatabaseSync, boardId: number, columnId: number, index: number): void {
	tx(db, () => {
		columnOf(db, boardId, columnId);
		const ids = db
			.prepare('SELECT id FROM board_columns WHERE board_id = ? ORDER BY position, id')
			.all(boardId)
			.map((r) => Number(r.id));
		const from = ids.indexOf(columnId);
		if (from < 0) return;
		ids.splice(from, 1);
		const to = Math.max(0, Math.min(Math.trunc(index), ids.length));
		ids.splice(to, 0, columnId);
		const upd = db.prepare('UPDATE board_columns SET position = ? WHERE id = ?');
		ids.forEach((id, pos) => upd.run(pos, id));
	});
}

// Coluna efetiva do item no agrupamento — a MESMA regra do boardView: em quadro
// personalizado, cartão sem atribuição (e não concluído) cai na primeira coluna.
export function effectiveColumn(db: DatabaseSync, board: Board, it: Item): string {
	switch (board.groupBy) {
		case 'state':
			return it.state;
		case 'project':
			return it.projectId == null ? NONE : String(it.projectId);
		case 'area': {
			const area = it.areaId ?? (it.projectId != null ? projectAreaId(db, it.projectId) : null);
			return area == null ? NONE : String(area);
		}
		default: {
			const assigned = db
				.prepare('SELECT column_id FROM board_cards WHERE board_id = ? AND item_id = ?')
				.get(board.id, it.id) as { column_id: unknown } | undefined;
			if (assigned != null) return String(assigned.column_id);
			// Concluído sem coluna não aparece em nenhuma (o "none" nunca casa).
			if (it.state === 'completed') return NONE;
			const first = db
				.prepare('SELECT id FROM board_columns WHERE board_id = ? ORDER BY position, id LIMIT 1')
				.get(board.id) as { id: unknown } | undefined;
			return first == null ? NONE : String(first.id);
		}
	}
}

// Reordenação manual da coluna (critério "manual"): os ids vêm na nova ordem
// e todos precisam pertencer à coluna — a posição global é redistribuída
// entre eles (o mesmo mecanismo do arraste nas listas).
export function reorderBoardColumn(db: DatabaseSync, boardId: number, columnKey: string, ids: number[]): void {
	tx(db, () => {
		const board = getBoard(db, boardId);
		assertColumnKey(db, board, columnKey);
		if (ids.length < 2 || new Set(ids).size !== ids.length) throw new GtdError('itens inválidos');
		if (!ids.every((id) => effectiveColumn(db, board, getItem(db, id)) === columnKey)) {
			throw new GtdError('itens inválidos');
		}
		reorderItems(db, ids);
	});
}

export function boardView(
	db: DatabaseSync,
	id: number,
	filter: ViewFilter,
	today: number,
	names: { none: string }
): BoardView {
	const board = getBoard(db, id);
	const items = listBoardItems(db, filter, today, board.projectId);
	const prefs = columnPrefs(db, id);
	const sorted = (key: string, list: Item[]) => sortBoardItems(list, prefs.get(key)?.sort ?? 'manual', today);
	const columns: BoardColumn[] = [];
	if (board.groupBy === 'state') {
		for (const c of db.prepare('SELECT * FROM board_columns WHERE board_id = ? ORDER BY position, id').all(id)) {
			const key = String(c.state_key);
			columns.push({
				key,
				id: Number(c.id),
				name: String(c.name),
				editable: true,
				sort: prefs.get(key)?.sort ?? 'manual',
				maxItems: prefs.get(key)?.maxItems ?? null,
				items: sorted(key, items.filter((i) => i.state === key))
			});
		}
	} else if (board.groupBy === 'custom') {
		const assigned = new Map(
			db
				.prepare('SELECT item_id, column_id FROM board_cards WHERE board_id = ?')
				.all(id)
				.map((r) => [Number(r.item_id), Number(r.column_id)])
		);
		const cols = db.prepare('SELECT * FROM board_columns WHERE board_id = ? ORDER BY position, id').all(id);
		const first = cols.length ? Number(cols[0].id) : null;
		// Cartões ainda não distribuídos ficam na primeira coluna; concluídos só aparecem se já foram colocados.
		for (const c of cols) {
			const cid = Number(c.id);
			const key = String(cid);
			columns.push({
				key,
				id: cid,
				name: String(c.name),
				editable: true,
				sort: prefs.get(key)?.sort ?? 'manual',
				maxItems: prefs.get(key)?.maxItems ?? null,
				items: sorted(
					key,
					items.filter((i) => (assigned.get(i.id) ?? (i.state === 'completed' ? null : first)) === cid)
				)
			});
		}
	} else if (board.groupBy === 'project') {
		const projects = board.projectId
			? db.prepare('SELECT id, name FROM projects WHERE id = ?').all(board.projectId)
			: db.prepare("SELECT id, name FROM projects WHERE state NOT IN ('completed', 'trash') ORDER BY name COLLATE NOCASE").all();
		columns.push({
			key: NONE,
			id: null,
			name: names.none,
			editable: false,
			sort: prefs.get(NONE)?.sort ?? 'manual',
			maxItems: prefs.get(NONE)?.maxItems ?? null,
			items: sorted(NONE, items.filter((i) => i.projectId == null))
		});
		for (const p of projects) {
			const key = String(p.id);
			columns.push({
				key,
				id: null,
				name: String(p.name),
				editable: false,
				sort: prefs.get(key)?.sort ?? 'manual',
				maxItems: prefs.get(key)?.maxItems ?? null,
				items: sorted(key, items.filter((i) => i.projectId === Number(p.id)))
			});
		}
	} else {
		const rows = db.prepare('SELECT id, name FROM areas ORDER BY position, id').all();
		const projectAreas = new Map(
			db
				.prepare('SELECT id, area_id FROM projects')
				.all()
				.map((r) => [Number(r.id), r.area_id == null ? null : Number(r.area_id)])
		);
		const areaOf = (i: Item) => i.areaId ?? (i.projectId ? (projectAreas.get(i.projectId) ?? null) : null);
		columns.push({
			key: NONE,
			id: null,
			name: names.none,
			editable: false,
			sort: prefs.get(NONE)?.sort ?? 'manual',
			maxItems: prefs.get(NONE)?.maxItems ?? null,
			items: sorted(NONE, items.filter((i) => areaOf(i) == null))
		});
		for (const a of rows) {
			const key = String(a.id);
			columns.push({
				key,
				id: null,
				name: String(a.name),
				editable: false,
				sort: prefs.get(key)?.sort ?? 'manual',
				maxItems: prefs.get(key)?.maxItems ?? null,
				items: sorted(key, items.filter((i) => areaOf(i) === Number(a.id)))
			});
		}
	}
	return { board, columns };
}

export function moveCard(
	db: DatabaseSync,
	boardId: number,
	itemId: number,
	columnKey: string,
	today: number
): void {
	const board = getBoard(db, boardId);
	const item = getItem(db, itemId);
	if (item.state === 'trash') throw new GtdError('item na lixeira');
	// Referência não tem estado de lista: mover quebraria o 'inbox' interno dela.
	if (item.kind === 'reference') throw new GtdError('referências não entram nos quadros');
	if (board.groupBy === 'state') {
		if (columnKey === item.state) return;
		// Colunas legadas de "Agendadas" (criadas antes de o estado sair de BOARD_STATES).
		if (columnKey === 'scheduled') {
			throw new GtdError('para agendar, defina a data de início no editor da ação');
		}
		if (columnKey === 'completed') completeItem(db, itemId, today);
		else if (!(BOARD_STATES as readonly string[]).includes(columnKey)) throw new GtdError('estado inválido');
		else moveItem(db, itemId, columnKey, today);
	} else if (board.groupBy === 'project') {
		if (columnKey !== NONE && !/^[1-9]\d*$/.test(columnKey)) throw new GtdError('coluna inválida');
		const pid = columnKey === NONE ? null : Number(columnKey);
		checkProject(db, pid);
		updateItem(db, itemId, { projectId: pid }, today);
	} else if (board.groupBy === 'area') {
		if (columnKey !== NONE && !/^[1-9]\d*$/.test(columnKey)) throw new GtdError('coluna inválida');
		const aid = columnKey === NONE ? null : Number(columnKey);
		if (aid != null && !db.prepare('SELECT 1 FROM areas WHERE id = ?').get(aid)) throw new GtdError('área inválida');
		updateItem(db, itemId, { areaId: aid }, today);
	} else {
		const col = columnOf(db, boardId, Number(columnKey));
		db.prepare(
			`INSERT INTO board_cards (board_id, item_id, column_id) VALUES (?, ?, ?)
			ON CONFLICT(board_id, item_id) DO UPDATE SET column_id = excluded.column_id`
		).run(boardId, itemId, Number(col.id));
	}
}
