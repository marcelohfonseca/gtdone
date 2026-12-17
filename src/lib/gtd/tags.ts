import type { DatabaseSync } from 'node:sqlite';
import { GtdError, startOfTodayUtc } from './core.ts';
import { listOpenItems, NO_FILTER, type Item, type ViewFilter } from './items.ts';
import type { NamedKind } from './organize.ts';
import { listProjects, type Project } from './projects.ts';

export type TagStats = {
	kind: NamedKind;
	id: number;
	name: string;
	color: string | null;
	openCount: number;
	overdueCount: number;
	doneCount: number;
	projectCount: number;
	// Só áreas: objetivos ativos da área.
	goalCount: number;
};

const TABLE: Record<NamedKind, string> = { areas: 'areas', tags: 'tags', contacts: 'contacts' };
const ORDER: Record<NamedKind, string> = { areas: 'e.position, e.id', tags: 'e.name COLLATE NOCASE', contacts: 'e.name COLLATE NOCASE' };
const LIVE_PROJECT = "p.state NOT IN ('completed', 'trash')";

// Como as ações chegam a cada tipo: contexto (item_tags), pessoa (delegada) ou área (própria ou do projeto).
const ITEMS_FROM: Record<NamedKind, string> = {
	tags: 'FROM item_tags x JOIN items i ON i.id = x.item_id WHERE x.tag_id = e.id AND i.kind = \'task\'',
	contacts: 'FROM items i WHERE i.delegated_to_id = e.id AND i.kind = \'task\'',
	areas:
		'FROM items i LEFT JOIN projects p ON p.id = i.project_id WHERE COALESCE(i.area_id, p.area_id) = e.id AND i.kind = \'task\''
};
const PROJECTS_COUNT: Record<NamedKind, string> = {
	tags: `(SELECT COUNT(*) FROM project_tags pt JOIN projects p ON p.id = pt.project_id WHERE pt.tag_id = e.id AND ${LIVE_PROJECT})`,
	contacts: '0',
	areas: `(SELECT COUNT(*) FROM projects p WHERE p.area_id = e.id AND ${LIVE_PROJECT})`
};
const GOALS_COUNT: Record<NamedKind, string> = {
	tags: '0',
	contacts: '0',
	areas: "(SELECT COUNT(*) FROM goals g WHERE g.area_id = e.id AND g.status = 'active')"
};

function statsSql(kind: NamedKind, where: string): string {
	const from = ITEMS_FROM[kind];
	const open = "i.state NOT IN ('completed', 'trash')";
	return `SELECT e.id, e.name, e.color,
		(SELECT COUNT(*) ${from} AND ${open}) AS open_count,
		(SELECT COUNT(*) ${from} AND ${open} AND i.due_at IS NOT NULL AND i.due_at < ?) AS overdue_count,
		(SELECT COUNT(*) ${from} AND i.state = 'completed') AS done_count,
		${PROJECTS_COUNT[kind]} AS project_count,
		${GOALS_COUNT[kind]} AS goal_count
		FROM ${TABLE[kind]} e ${where} ORDER BY ${ORDER[kind]}`;
}

function map(kind: NamedKind, r: Record<string, unknown>): TagStats {
	return {
		kind,
		id: Number(r.id),
		name: String(r.name),
		color: r.color == null ? null : String(r.color),
		openCount: Number(r.open_count),
		overdueCount: Number(r.overdue_count),
		doneCount: Number(r.done_count),
		projectCount: Number(r.project_count),
		goalCount: Number(r.goal_count)
	};
}

// Todos os cadastros de um tipo, com a contagem de ações abertas, atrasadas e concluídas.
export function listTagStats(db: DatabaseSync, kind: NamedKind, today = startOfTodayUtc()): TagStats[] {
	return db
		.prepare(statsSql(kind, ''))
		.all(today)
		.map((r) => map(kind, r));
}

export function getTagStats(db: DatabaseSync, kind: NamedKind, id: number, today = startOfTodayUtc()): TagStats {
	const r = db.prepare(statsSql(kind, 'WHERE e.id = ?')).get(today, id);
	if (!r) throw new GtdError('cadastro não encontrado', 404);
	return map(kind, r);
}

function filterFor(kind: NamedKind, id: number, base: ViewFilter = NO_FILTER): ViewFilter {
	return {
		...base,
		area: kind === 'areas' ? id : base.area,
		tagId: kind === 'tags' ? id : base.tagId,
		contactId: kind === 'contacts' ? id : base.contactId
	};
}

// `base` traz o filtro global de área (cookie gtdone_area): a página de um
// contexto/pessoa segue o mesmo recorte das outras listas.
export function listTagItems(
	db: DatabaseSync,
	kind: NamedKind,
	id: number,
	today = startOfTodayUtc(),
	base: ViewFilter = NO_FILTER
): Item[] {
	return listOpenItems(db, filterFor(kind, id, base), today);
}

// Pessoas não se aplicam a projetos.
export function listTagProjects(
	db: DatabaseSync,
	kind: NamedKind,
	id: number,
	today = startOfTodayUtc(),
	base: ViewFilter = NO_FILTER
): Project[] {
	if (kind === 'contacts') return [];
	return listProjects(db, ['active', 'later', 'scheduled', 'someday'], filterFor(kind, id, base), today);
}
