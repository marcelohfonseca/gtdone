import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { GtdError, startOfTodayUtc } from './core.ts';
import { ensureTagIds, parseTagNames, assertSomedayCategory } from './organize.ts';
import { type ViewFilter, NO_FILTER, getItem, restoreItem, tx } from './items.ts';

export const PROJECT_STATES = ['active', 'later', 'scheduled', 'someday'] as const;
export type ProjectState = (typeof PROJECT_STATES)[number];

export type Project = {
	id: number;
	name: string;
	desiredOutcome: string;
	notes: string;
	state: string;
	areaId: number | null;
	startsAt: number | null;
	dueAt: number | null;
	completedAt: number | null;
	tags: string[];
	openCount: number;
	// Ações já concluídas (base do progresso: concluídas ÷ concluídas + abertas).
	doneCount: number;
	overdueCount: number;
	// Título da próxima ação disponível (primeira em Próximas, por posição).
	nextAction: string | null;
	executionMode: 'parallel' | 'sequential';
	// Ativo sem nenhuma ação disponível em Próximas.
	stalled: boolean;
	// Categoria de Algum dia (para projetos someday na página /someday).
	somedayCategoryId: number | null;
};

export type ProjectInput = {
	name?: unknown;
	desiredOutcome?: unknown;
	notes?: unknown;
	state?: unknown;
	areaId?: number | null;
	startsAt?: number | null;
	dueAt?: number | null;
	tags?: unknown;
	executionMode?: unknown;
	somedayCategoryId?: number | null;
};

const SELECT = `
	SELECT p.*,
		(SELECT group_concat(t.name, char(31)) FROM project_tags pt JOIN tags t ON t.id = pt.tag_id
			WHERE pt.project_id = p.id) AS tag_names,
		(SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'task'
			AND i.state NOT IN ('completed', 'trash') AND i.due_at < ?) AS overdue_count,
		(SELECT COUNT(*) FROM items i WHERE i.project_id = p.id
			AND i.state NOT IN ('completed', 'trash')) AS open_count,
		(SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'task'
			AND i.state = 'next') AS next_count,
		(SELECT COUNT(*) FROM items i WHERE i.project_id = p.id AND i.kind = 'task'
			AND i.state = 'completed') AS done_count,
		(SELECT i.title FROM items i WHERE i.project_id = p.id AND i.kind = 'task'
			AND i.state = 'next' ORDER BY i.position, i.id LIMIT 1) AS next_action
	FROM projects p`;

function num(v: unknown): number | null {
	return v == null ? null : Number(v);
}

function map(r: Record<string, unknown>): Project {
	return {
		id: Number(r.id),
		name: String(r.name),
		desiredOutcome: String(r.desired_outcome),
		notes: String(r.notes),
		state: String(r.state),
		areaId: num(r.area_id),
		startsAt: num(r.starts_at),
		dueAt: num(r.due_at),
		completedAt: num(r.completed_at),
		tags: r.tag_names ? String(r.tag_names).split('\x1f').sort() : [],
		openCount: Number(r.open_count),
		doneCount: Number(r.done_count),
		overdueCount: Number(r.overdue_count),
		nextAction: r.next_action == null ? null : String(r.next_action),
		executionMode: r.execution_mode === 'sequential' ? 'sequential' : 'parallel',
		stalled: r.state === 'active' && Number(r.next_count) === 0,
		somedayCategoryId: num(r.someday_category_id)
	};
}

export function getProject(db: DatabaseSync, id: number, today = startOfTodayUtc()): Project {
	const r = db.prepare(`${SELECT} WHERE p.id = ?`).get(today, id);
	if (!r) throw new GtdError('projeto não encontrado', 404);
	return map(r);
}

// Projetos por ids, na ordem recebida (usado pelos vínculos de objetivo).
export function listProjectsByIds(db: DatabaseSync, ids: number[], today = startOfTodayUtc()): Project[] {
	if (!ids.length) return [];
	const marks = ids.map(() => '?').join(',');
	const rows = db
		.prepare(`${SELECT} WHERE p.id IN (${marks})`)
		.all(today, ...ids) as Record<string, unknown>[];
	const byId = new Map(rows.map((r) => [Number(r.id), r]));
	return ids
		.map((id) => byId.get(id))
		.filter((r): r is Record<string, unknown> => r != null)
		.map(map);
}

function resolveState(state: string, startsAt: number | null, today: number): ProjectState {
	if (!(PROJECT_STATES as readonly string[]).includes(state)) throw new GtdError('estado inválido');
	if (state === 'scheduled') {
		if (startsAt == null) throw new GtdError('informe a data de início para agendar');
		return startsAt <= today ? 'active' : 'scheduled';
	}
	return state as ProjectState;
}

function cleanMode(v: unknown, fallback: Project['executionMode']): Project['executionMode'] {
	if (v == null || v === '') return fallback;
	if (v !== 'parallel' && v !== 'sequential') throw new GtdError('modo de execução inválido');
	return v;
}

function setTags(db: DatabaseSync, id: number, tags: unknown) {
	db.prepare('DELETE FROM project_tags WHERE project_id = ?').run(id);
	for (const t of ensureTagIds(db, parseTagNames(tags))) {
		db.prepare('INSERT OR IGNORE INTO project_tags (project_id, tag_id) VALUES (?, ?)').run(id, t);
	}
}

export function createProject(db: DatabaseSync, input: ProjectInput, today: number): number {
	return tx(db, () => {
		const name = String(input.name ?? '').trim();
		if (!name) throw new GtdError('informe o nome do projeto');
		const startsAt = input.startsAt ?? null;
		const dueAt = input.dueAt ?? null;
		const state = resolveState(String(input.state ?? 'active'), startsAt, today);
		// Projetos sempre validam: início depois do prazo é inconsistência.
		if (startsAt != null && dueAt != null && startsAt > dueAt) {
			throw new GtdError('a data de início não pode ser depois do prazo');
		}
		const somedayCategoryId =
			input.somedayCategoryId === undefined ? null : assertSomedayCategory(db, input.somedayCategoryId);
		const now = Date.now();
		const pos = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM projects').get();
		const id = Number(
			db
				.prepare(
					`INSERT INTO projects (name, desired_outcome, notes, state, area_id, starts_at, due_at,
						execution_mode, someday_category_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
				)
				.run(
					name,
					String(input.desiredOutcome ?? ''),
					String(input.notes ?? ''),
					state,
					input.areaId ?? null,
					startsAt,
					dueAt,
					cleanMode(input.executionMode, 'parallel'),
					somedayCategoryId,
					Number(pos?.p ?? 0),
					now,
					now
				).lastInsertRowid
		);
		if (input.tags) setTags(db, id, input.tags);
		return id;
	});
}

// Revisão: alinha a área do projeto e das ações que divergem dela.
// Toca só em itens com área explícita diferente da escolhida; quem herda (sem área própria) segue herdando.
export function alignProjectArea(db: DatabaseSync, id: number, areaId: number | null, today: number): void {
	if (areaId != null && !db.prepare('SELECT id FROM areas WHERE id = ?').get(areaId)) {
		throw new GtdError('área inválida');
	}
	db.exec('BEGIN;');
	try {
		updateProject(db, id, { areaId }, today);
		db.prepare(
			`UPDATE items SET area_id = ?, updated_at = ?
			 WHERE project_id = ? AND state NOT IN ('completed', 'trash')
			 AND area_id IS NOT NULL AND (? IS NULL OR area_id != ?)`
		).run(areaId, Date.now(), id, areaId, areaId);
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

// Projetos ativos e, para cada um, as áreas de ações abertas que divergem da área do projeto.
export function divergentItemAreas(db: DatabaseSync): Map<number, { areaId: number; count: number }[]> {
	const rows = db
		.prepare(
			`SELECT i.project_id AS pid, i.area_id AS aid, COUNT(*) AS n
			 FROM items i JOIN projects p ON p.id = i.project_id
			 WHERE p.state = 'active' AND i.state NOT IN ('completed', 'trash')
			 AND i.area_id IS NOT NULL AND (p.area_id IS NULL OR i.area_id != p.area_id)
			 GROUP BY i.project_id, i.area_id`
		)
		.all() as { pid: number; aid: number; n: number }[];
	const out = new Map<number, { areaId: number; count: number }[]>();
	for (const r of rows) {
		const list = out.get(Number(r.pid)) ?? [];
		list.push({ areaId: Number(r.aid), count: Number(r.n) });
		out.set(Number(r.pid), list);
	}
	return out;
}

export function updateProject(
	db: DatabaseSync,
	id: number,
	input: ProjectInput,
	today: number
): void {
	tx(db, () => {
		const cur = getProject(db, id, today);
		if (cur.state === 'completed' || cur.state === 'trash') {
			throw new GtdError('restaure o projeto antes de editar');
		}
		const name = String(input.name ?? cur.name).trim();
		if (!name) throw new GtdError('informe o nome do projeto');
		const startsAt = input.startsAt === undefined ? cur.startsAt : input.startsAt;
		const state = resolveState(String(input.state ?? cur.state), startsAt, today);
		// Entrar em Algum dia vindo de outro estado zera as datas (sem compromisso
		// atual), como nos itens; quem já está lá mantém o que os dados tiverem.
		const bare = state === 'someday' && cur.state !== 'someday';
		const dueAt = bare ? null : input.dueAt === undefined ? cur.dueAt : input.dueAt;
		// Projetos sempre validam: início depois do prazo é inconsistência.
		if (startsAt != null && dueAt != null && startsAt > dueAt) {
			throw new GtdError('a data de início não pode ser depois do prazo');
		}
		const somedayCategoryId =
			input.somedayCategoryId === undefined
				? cur.somedayCategoryId
				: assertSomedayCategory(db, input.somedayCategoryId);
		db.prepare(
			`UPDATE projects SET name = ?, desired_outcome = ?, notes = ?, state = ?, area_id = ?,
				starts_at = ?, due_at = ?, execution_mode = ?, someday_category_id = ?, updated_at = ? WHERE id = ?`
		).run(
			name,
			String(input.desiredOutcome ?? cur.desiredOutcome),
			String(input.notes ?? cur.notes),
			state,
			input.areaId === undefined ? cur.areaId : input.areaId,
			bare ? null : startsAt,
			dueAt,
			cleanMode(input.executionMode, cur.executionMode),
			somedayCategoryId,
			Date.now(),
			id
		);
		if (input.tags !== undefined) setTags(db, id, input.tags);
	});
}

export function listProjects(
	db: DatabaseSync,
	states: readonly string[] = ['active'],
	filter: ViewFilter = NO_FILTER,
	today = startOfTodayUtc()
): Project[] {
	const params: SQLInputValue[] = [today, ...states];
	let where = `p.state IN (${states.map(() => '?').join(',')})`;
	if (filter.area === 'none') where += ' AND p.area_id IS NULL';
	else if (filter.area != null) {
		where += ' AND p.area_id = ?';
		params.push(filter.area);
	}
	if (filter.tagId === 'none') where += ' AND NOT EXISTS (SELECT 1 FROM project_tags x WHERE x.project_id = p.id)';
	else if (filter.tagId != null) {
		where += ' AND EXISTS (SELECT 1 FROM project_tags x WHERE x.project_id = p.id AND x.tag_id = ?)';
		params.push(filter.tagId);
	}
	return db
		.prepare(`${SELECT} WHERE ${where} ORDER BY p.position, p.id`)
		.all(...params)
		.map(map);
}

// Concluir com `withItems` fecha também as ações abertas do projeto, com o mesmo
// carimbo de completed_at: a reabertura do projeto devolve exatamente essas ações
// (o mesmo par lixeira/restaurar). Recorrências não geram a próxima ocorrência —
// o projeto está sendo encerrado, não cada ação.
export function completeProject(db: DatabaseSync, id: number, withItems = false): void {
	const now = Date.now();
	getProject(db, id);
	db.exec('BEGIN;');
	try {
		db.prepare("UPDATE projects SET state = 'completed', completed_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
		if (withItems) {
			db.prepare(
				`UPDATE items SET previous_state = state, state = 'completed', completed_at = ?, updated_at = ?
				WHERE project_id = ? AND state NOT IN ('completed', 'trash')`
			).run(now, now, id);
		}
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

// Ações encerradas junto com o projeto (mesmo carimbo) voltam com ele; as concluídas
// individualmente antes permanecem no Diário.
export function reopenProject(db: DatabaseSync, id: number, today = startOfTodayUtc()): void {
	const cur = getProject(db, id, today);
	if (cur.state !== 'completed') return;
	const stamp = cur.completedAt;
	db.exec('BEGIN;');
	try {
		if (stamp != null) {
			const rows = db
				.prepare("SELECT id FROM items WHERE project_id = ? AND state = 'completed' AND completed_at = ?")
				.all(id, stamp);
			for (const r of rows) restoreItem(db, Number(r.id), today);
		}
		db.prepare("UPDATE projects SET state = 'active', completed_at = NULL, updated_at = ? WHERE id = ?").run(Date.now(), id);
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

// Projeto na lixeira leva junto as ações abertas; o carimbo de tempo em completed_at/updated_at
// identifica quais ações voltam na restauração.
export function trashProject(db: DatabaseSync, id: number): void {
	const cur = getProject(db, id);
	if (cur.state === 'trash') return;
	const now = Date.now();
	db.exec('BEGIN;');
	try {
		db.prepare(
			`UPDATE items SET previous_state = state, state = 'trash', updated_at = ?
			WHERE project_id = ? AND state NOT IN ('completed', 'trash')`
		).run(now, id);
		db.prepare("UPDATE projects SET state = 'trash', completed_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

export function restoreProject(db: DatabaseSync, id: number, today: number): void {
	const cur = getProject(db, id, today);
	if (cur.state !== 'trash') return;
	const stamp = cur.completedAt;
	db.exec('BEGIN;');
	try {
		if (stamp != null) {
			const rows = db.prepare("SELECT id FROM items WHERE project_id = ? AND state = 'trash' AND updated_at = ?").all(id, stamp);
			for (const r of rows) restoreItem(db, Number(r.id), today);
		}
		db.prepare("UPDATE projects SET state = 'active', completed_at = NULL, updated_at = ? WHERE id = ?").run(Date.now(), id);
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

// Ações abertas na lixeira do projeto são excluídas junto; as concluídas ficam
// no Diário, desvinculadas (items.project_id não tem ON DELETE, então sem isso
// o DELETE abaixo violaria a FK).
export function deleteProjectPermanently(db: DatabaseSync, id: number): void {
	if (getProject(db, id).state !== 'trash') throw new GtdError('só é possível excluir projetos da lixeira');
	db.exec('BEGIN;');
	try {
		db.prepare("DELETE FROM items WHERE project_id = ? AND state = 'trash'").run(id);
		db.prepare('UPDATE items SET project_id = NULL, updated_at = ? WHERE project_id = ?').run(Date.now(), id);
		db.prepare('DELETE FROM projects WHERE id = ?').run(id);
		db.exec('COMMIT;');
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

export function activateScheduledProjects(db: DatabaseSync, today: number): void {
	db.prepare(
		`UPDATE projects SET state = 'active', updated_at = ?
		WHERE state = 'scheduled' AND starts_at IS NOT NULL AND starts_at <= ?`
	).run(Date.now(), today);
}

// Transforma uma ação em projeto: o título vira o nome, a execução guardada é aplicada
// e a ação sai da lista.
export function projectFromItem(db: DatabaseSync, itemId: number, today: number): number {
	const item = getItem(db, itemId);
	db.exec('BEGIN;');
	try {
		const id = createProject(
			db,
			{
				name: item.title,
				notes: item.notes,
				areaId: item.areaId,
				tags: item.tags.join(','),
				executionMode: item.executionMode ?? undefined,
				somedayCategoryId: item.somedayCategoryId ?? undefined
			},
			today
		);
		db.prepare("UPDATE items SET state = 'trash', previous_state = ?, updated_at = ? WHERE id = ?").run(
			item.state === 'trash' || item.state === 'completed' ? 'inbox' : item.state,
			Date.now(),
			itemId
		);
		db.exec('COMMIT;');
		return id;
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}
