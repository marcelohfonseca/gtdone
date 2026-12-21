import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations, currentVersion } from '#lib/db/migrations.ts';
import { createNamed, createSomedayCategory, listSomedayCategories } from './organize.ts';
import { captureItem, getItem, moveItem, updateItem } from './items.ts';
import { createProject, getProject, projectFromItem, updateProject } from './projects.ts';
import { somedayClearNotice } from './core.ts';

const TODAY = Date.UTC(2026, 0, 1);
const DAY = 86_400_000;

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

describe('categorias de algum dia', () => {
	it('a migração 14 cria someday_categories e as colunas de items', () => {
		const db = memDb();
		try {
			expect(currentVersion(db)).toBe(20);
			const tables = (
				db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
			).map((r) => r.name);
			expect(tables).toContain('someday_categories');
			const cols = (db.prepare('PRAGMA table_info(items)').all() as { name: string }[]).map((r) => r.name);
			expect(cols).toContain('someday_category_id');
			expect(cols).toContain('execution_mode');
			const pcols = (db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).map((r) => r.name);
			expect(pcols).toContain('someday_category_id');
		} finally {
			db.close();
		}
	});

	it('a migração 14 preserva os itens existentes', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		try {
			runMigrations(db, 13);
			// Semeado cru: captureItem grava as colunas da v14, inexistentes aqui.
			const before = Number(
				db
					.prepare(
						"INSERT INTO items (title, state, position, created_at, updated_at) VALUES ('já existia', 'someday', 0, ?, ?)"
					)
					.run(Date.now(), Date.now()).lastInsertRowid
			);
			runMigrations(db, 14);
			const item = getItem(db, before);
			expect(item.title).toBe('já existia');
			expect(item.somedayCategoryId).toBeNull();
			expect(item.executionMode).toBeNull();
		} finally {
			db.close();
		}
	});

	it('a migração 15 adiciona someday_category_id a projects preservando os dados', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		try {
			runMigrations(db, 14);
			const now = Date.now();
			db.prepare(
				"INSERT INTO projects (name, state, position, created_at, updated_at) VALUES ('P', 'active', 0, ?, ?)"
			).run(now, now);
			runMigrations(db, 15);
			const pcols = (db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).map((r) => r.name);
			expect(pcols).toContain('someday_category_id');
			// v14 → v17 no mesmo banco: nada se perde no caminho completo
			runMigrations(db);
			expect(db.prepare('SELECT name FROM projects').get()).toMatchObject({ name: 'P' });
		} finally {
			db.close();
		}
	});

	it('a migração 16 torna explícita a área herdada do projeto', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		try {
			runMigrations(db, 15);
			const area = createNamed(db, 'areas', 'Trabalho');
			const p = createProject(db, { name: 'P', areaId: area }, TODAY);
			// Semeado cru, sem o preenchimento da captura: só a migração deve preencher.
			const inheriting = Number(
				db
					.prepare(
						"INSERT INTO items (kind, title, state, project_id, position, created_at, updated_at) VALUES ('task', 'sem área', 'next', ?, 0, 0, 0)"
					)
					.run(p).lastInsertRowid
			);
			const loose = captureItem(db, { title: 'avulsa', state: 'next' }, TODAY);
			runMigrations(db, 16);
			expect(getItem(db, inheriting).areaId).toBe(area);
			expect(getItem(db, loose).areaId).toBeNull();
		} finally {
			db.close();
		}
	});

	it('cria, vincula, valida e limpa a categoria', () => {
		const db = memDb();
		try {
			const cat = createSomedayCategory(db, 'Viagens');
			createSomedayCategory(db, 'Leitura');
			expect(listSomedayCategories(db).map((c) => c.name)).toEqual(['Leitura', 'Viagens']);
			expect(() => createSomedayCategory(db, 'viagens')).toThrow();
			const id = captureItem(db, { title: 'Ir ao Japão', state: 'someday' }, TODAY);
			updateItem(db, id, { somedayCategoryId: cat }, TODAY);
			expect(getItem(db, id).somedayCategoryId).toBe(cat);
			// Categoria inexistente é rejeitada; vazio desvincula.
			expect(() => updateItem(db, id, { somedayCategoryId: 999 }, TODAY)).toThrow();
			updateItem(db, id, { somedayCategoryId: null }, TODAY);
			expect(getItem(db, id).somedayCategoryId).toBeNull();
		} finally {
			db.close();
		}
	});

	it('a execução e a categoria guardadas são aplicadas ao virar projeto', () => {
		const db = memDb();
		try {
			const cat = createSomedayCategory(db, 'Viagens');
			const id = captureItem(db, { title: 'Aprender panificação', state: 'someday' }, TODAY);
			updateItem(db, id, { executionMode: 'sequential', somedayCategoryId: cat }, TODAY);
			expect(getItem(db, id).executionMode).toBe('sequential');
			expect(() => updateItem(db, id, { executionMode: 'mixed' }, TODAY)).toThrow();
			const pid = projectFromItem(db, id, TODAY);
			expect(getProject(db, pid, TODAY).executionMode).toBe('sequential');
			expect(getProject(db, pid, TODAY).somedayCategoryId).toBe(cat);
			// Sem preferência guardada, o projeto nasce paralelo e sem categoria.
			const other = captureItem(db, { title: 'Sem preferência' }, TODAY);
			const pid2 = projectFromItem(db, other, TODAY);
			expect(getProject(db, pid2, TODAY).executionMode).toBe('parallel');
			expect(getProject(db, pid2, TODAY).somedayCategoryId).toBeNull();
		} finally {
			db.close();
		}
	});

	it('vincula, valida e limpa a categoria de um projeto someday', () => {
		const db = memDb();
		try {
			const cat = createSomedayCategory(db, 'Ideias');
			const pid = createProject(db, { name: 'Cruzeiro de formatura', state: 'someday', somedayCategoryId: cat }, TODAY);
			expect(getProject(db, pid, TODAY).somedayCategoryId).toBe(cat);
			updateProject(db, pid, { somedayCategoryId: null }, TODAY);
			expect(getProject(db, pid, TODAY).somedayCategoryId).toBeNull();
			expect(() => updateProject(db, pid, { somedayCategoryId: 999 }, TODAY)).toThrow();
		} finally {
			db.close();
		}
	});
});

describe('mover para Algum dia zera o compromisso', () => {
	it('moveItem zera início, prazo e repetição ao entrar no estado', () => {
		const db = memDb();
		try {
			const id = captureItem(
				db,
				{ title: 'Relatório', state: 'inbox', dueAt: TODAY + 2 * DAY, startsAt: TODAY + DAY, recurrence: 'weekly:1' },
				TODAY
			);
			moveItem(db, id, 'someday', TODAY);
			expect(getItem(db, id)).toMatchObject({ state: 'someday', dueAt: null, startsAt: null, recurrence: null });
		} finally {
			db.close();
		}
	});

	it('updateItem para Algum dia zera as datas e ignora a repetição enviada', () => {
		const db = memDb();
		try {
			const id = captureItem(db, { title: 'Relatório', state: 'inbox', dueAt: TODAY + DAY }, TODAY);
			updateItem(db, id, { state: 'someday', recurrence: 'weekly:1' }, TODAY);
			expect(getItem(db, id)).toMatchObject({ state: 'someday', dueAt: null, recurrence: null });
		} finally {
			db.close();
		}
	});

	it('item que já está em Algum dia mantém as datas ao ser editado', () => {
		const db = memDb();
		try {
			const id = captureItem(db, { title: 'Relatório', state: 'someday', dueAt: TODAY + DAY }, TODAY);
			updateItem(db, id, { dueAt: TODAY + 2 * DAY }, TODAY);
			expect(getItem(db, id)).toMatchObject({ state: 'someday', dueAt: TODAY + 2 * DAY });
		} finally {
			db.close();
		}
	});

	it('mover para outras listas mantém as datas', () => {
		const db = memDb();
		try {
			const id = captureItem(db, { title: 'Relatório', state: 'inbox', dueAt: TODAY + DAY }, TODAY);
			moveItem(db, id, 'later', TODAY);
			expect(getItem(db, id)).toMatchObject({ state: 'later', dueAt: TODAY + DAY });
		} finally {
			db.close();
		}
	});

	it('o aviso menciona apenas o que será zerado', () => {
		expect(somedayClearNotice(null, null, null)).toBe('');
		expect(somedayClearNotice(null, null, 'weekly:1')).toBe('');
		expect(somedayClearNotice(TODAY, null, null)).toBe('Mover para Algum dia zera o prazo. Continuar?');
		expect(somedayClearNotice(null, TODAY, null)).toBe('Mover para Algum dia zera a data de início. Continuar?');
		expect(somedayClearNotice(TODAY, TODAY, null)).toBe(
			'Mover para Algum dia zera a data de início e o prazo. Continuar?'
		);
		expect(somedayClearNotice(TODAY, null, 'weekly:1')).toBe(
			'Mover para Algum dia zera o prazo e remove a repetição. Continuar?'
		);
		expect(somedayClearNotice(null, TODAY, 'weekly:1')).toBe(
			'Mover para Algum dia zera a data de início e remove a repetição. Continuar?'
		);
		expect(somedayClearNotice(TODAY, TODAY, 'weekly:1')).toBe(
			'Mover para Algum dia zera a data de início e o prazo e remove a repetição. Continuar?'
		);
	});

	it('projeto: updateProject para Algum dia zera as datas; quem já está mantém', () => {
		const db = memDb();
		try {
			const pid = createProject(
				db,
				{ name: 'Site pessoal', state: 'active', startsAt: TODAY + DAY, dueAt: TODAY + 2 * DAY },
				TODAY
			);
			updateProject(db, pid, { state: 'someday' }, TODAY);
			expect(getProject(db, pid, TODAY)).toMatchObject({ state: 'someday', startsAt: null, dueAt: null });
			// Sem transição (já é Algum dia), as datas seguem editáveis.
			updateProject(db, pid, { dueAt: TODAY + 3 * DAY }, TODAY);
			expect(getProject(db, pid, TODAY).dueAt).toBe(TODAY + 3 * DAY);
		} finally {
			db.close();
		}
	});
});
