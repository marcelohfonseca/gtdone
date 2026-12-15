import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import { captureItem, completeItem } from './items.ts';
import { createNamed } from './organize.ts';
import { createProject } from './projects.ts';
import { getTagStats, listTagItems, listTagProjects, listTagStats } from './tags.ts';

const DAY = 86_400_000;
const TODAY = Date.UTC(2026, 0, 10);

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

describe('tag overview', () => {
	it('counts open, overdue and completed actions per context', () => {
		const db = memDb();
		const ctx = createNamed(db, 'tags', 'Computador');
		createNamed(db, 'tags', 'Sem uso');
		const a = captureItem(db, { title: 'a', state: 'next', tags: 'Computador' }, TODAY);
		captureItem(db, { title: 'b', state: 'next', tags: 'Computador', dueAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'c', state: 'waiting', tags: 'Computador', dueAt: TODAY + DAY }, TODAY);
		captureItem(db, { title: 'sem tag', state: 'next' }, TODAY);
		completeItem(db, a, TODAY);
		const stats = listTagStats(db, 'tags', TODAY);
		expect(stats.map((s) => s.name)).toEqual(['Computador', 'Sem uso']);
		expect(stats[0]).toMatchObject({ id: ctx, openCount: 2, overdueCount: 1, doneCount: 1, projectCount: 0 });
		expect(stats[1]).toMatchObject({ openCount: 0, overdueCount: 0, doneCount: 0 });
		expect(listTagItems(db, 'tags', ctx, TODAY).map((i) => i.title)).toEqual(['b', 'c']);
	});

	it('uses the inherited project area for areas and lists their projects', () => {
		const db = memDb();
		const area = createNamed(db, 'areas', 'Casa');
		const other = createNamed(db, 'areas', 'Trabalho');
		const proj = createProject(db, { name: 'Reforma', areaId: area }, TODAY);
		createProject(db, { name: 'Outro', areaId: other }, TODAY);
		captureItem(db, { title: 'herda', state: 'next', projectId: proj }, TODAY);
		captureItem(db, { title: 'própria', state: 'inbox', areaId: area }, TODAY);
		captureItem(db, { title: 'de outra', state: 'next', areaId: other }, TODAY);
		const stats = getTagStats(db, 'areas', area, TODAY);
		expect(stats).toMatchObject({ openCount: 2, projectCount: 1 });
		expect(listTagItems(db, 'areas', area, TODAY).map((i) => i.title).sort()).toEqual(['herda', 'própria']);
		expect(listTagProjects(db, 'areas', area, TODAY).map((p) => p.name)).toEqual(['Reforma']);
	});

	it('counts delegated actions for people and never lists projects for them', () => {
		const db = memDb();
		const ana = createNamed(db, 'contacts', 'Ana');
		captureItem(db, { title: 'pedir', state: 'waiting', contactId: ana }, TODAY);
		captureItem(db, { title: 'outra', state: 'next' }, TODAY);
		expect(getTagStats(db, 'contacts', ana, TODAY)).toMatchObject({ openCount: 1, projectCount: 0 });
		expect(listTagItems(db, 'contacts', ana, TODAY).map((i) => i.title)).toEqual(['pedir']);
		expect(listTagProjects(db, 'contacts', ana, TODAY)).toEqual([]);
	});

	it('counts projects tagged with a context and rejects unknown ids', () => {
		const db = memDb();
		const ctx = createNamed(db, 'tags', 'Foco');
		createProject(db, { name: 'P', tags: 'Foco' }, TODAY);
		expect(getTagStats(db, 'tags', ctx, TODAY).projectCount).toBe(1);
		expect(listTagProjects(db, 'tags', ctx, TODAY)).toHaveLength(1);
		expect(() => getTagStats(db, 'tags', 999, TODAY)).toThrow();
	});
});
