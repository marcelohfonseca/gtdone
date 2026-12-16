import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations, currentVersion } from '#lib/db/migrations.ts';
import { createSomedayCategory, listSomedayCategories } from './organize.ts';
import { captureItem, getItem, updateItem } from './items.ts';
import { getProject, projectFromItem } from './projects.ts';

const TODAY = Date.UTC(2026, 0, 1);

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
			expect(currentVersion(db)).toBe(14);
			const tables = (
				db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
			).map((r) => r.name);
			expect(tables).toContain('someday_categories');
			const cols = (db.prepare('PRAGMA table_info(items)').all() as { name: string }[]).map((r) => r.name);
			expect(cols).toContain('someday_category_id');
			expect(cols).toContain('execution_mode');
		} finally {
			db.close();
		}
	});

	it('a migração 14 preserva os itens existentes', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		try {
			runMigrations(db, 13);
			const before = captureItem(db, { title: 'já existia', state: 'someday' }, TODAY);
			runMigrations(db, 14);
			const item = getItem(db, before);
			expect(item.title).toBe('já existia');
			expect(item.somedayCategoryId).toBeNull();
			expect(item.executionMode).toBeNull();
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

	it('a execução guardada é preservada e aplicada ao virar projeto', () => {
		const db = memDb();
		try {
			const id = captureItem(db, { title: 'Aprender panificação', state: 'someday' }, TODAY);
			updateItem(db, id, { executionMode: 'sequential' }, TODAY);
			expect(getItem(db, id).executionMode).toBe('sequential');
			expect(() => updateItem(db, id, { executionMode: 'mixed' }, TODAY)).toThrow();
			const pid = projectFromItem(db, id, TODAY);
			expect(getProject(db, pid, TODAY).executionMode).toBe('sequential');
			// Sem preferência guardada, o projeto nasce paralelo (padrão).
			const other = captureItem(db, { title: 'Sem preferência' }, TODAY);
			const pid2 = projectFromItem(db, other, TODAY);
			expect(getProject(db, pid2, TODAY).executionMode).toBe('parallel');
		} finally {
			db.close();
		}
	});
});
