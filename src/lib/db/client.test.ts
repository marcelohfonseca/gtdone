import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase, closeDatabase, type Database } from './client.ts';
import { currentVersion, runMigrations } from './migrations.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function freshDb(): Database {
	return openDatabase(join(mkdtempSync(join(tmpdir(), 'gtdone-')), 'test.db'));
}

describe('openDatabase', () => {
	it('a migração 17 remove a tabela morta item_contacts preservando o resto', () => {
		const db = new DatabaseSync(join(mkdtempSync(join(tmpdir(), 'gtdone-')), 'test.db'));
		try {
			runMigrations(db, 1);
			const now = Date.now();
			db.prepare('INSERT INTO areas (name, position, created_at, updated_at) VALUES (?, 0, ?, ?)').run(
				'Casa',
				now,
				now
			);
			db.prepare("INSERT INTO contacts (name, created_at, updated_at) VALUES ('Ana', ?, ?)").run(now, now);
			db.prepare('INSERT INTO items (title, created_at, updated_at) VALUES (?, ?, ?)').run('x', now, now);
			db.prepare('INSERT INTO item_contacts (item_id, contact_id) VALUES (1, 1)').run();
			runMigrations(db);
			expect(currentVersion(db)).toBe(20);
			expect(
				db.prepare("SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name='item_contacts'").get()
			).toMatchObject({ c: 0 });
			expect(db.prepare('SELECT name FROM areas').get()).toMatchObject({ name: 'Casa' });
		} finally {
			closeDatabase(db);
		}
	});

	it('a migração 19 normaliza referências para o estado inbox, sem tocar nas tarefas', () => {
		const db = new DatabaseSync(join(mkdtempSync(join(tmpdir(), 'gtdone-')), 'test.db'));
		try {
			runMigrations(db, 18);
			const now = Date.now();
			const ins = db.prepare(
				"INSERT INTO items (kind, title, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
			);
			const ref = Number(ins.run('reference', 'r someday', 'someday', now, now).lastInsertRowid);
			const refNext = Number(ins.run('reference', 'r next', 'next', now, now).lastInsertRowid);
			const refDone = Number(ins.run('reference', 'r feita', 'completed', now, now).lastInsertRowid);
			const task = Number(ins.run('task', 't someday', 'someday', now, now).lastInsertRowid);
			runMigrations(db);
			expect(currentVersion(db)).toBe(20);
			expect(db.prepare('SELECT state FROM items WHERE id = ?').get(ref)).toEqual({ state: 'inbox' });
			expect(db.prepare('SELECT state FROM items WHERE id = ?').get(refNext)).toEqual({ state: 'inbox' });
			// Concluída e na lixeira ficam como estão.
			expect(db.prepare('SELECT state FROM items WHERE id = ?').get(refDone)).toEqual({ state: 'completed' });
			expect(db.prepare('SELECT state FROM items WHERE id = ?').get(task)).toEqual({ state: 'someday' });
		} finally {
			closeDatabase(db);
		}
	});

	it('aplica as migrações e define a versão atual do schema', () => {
		const db = freshDb();
		try {
			expect(currentVersion(db)).toBe(20);
		} finally {
			closeDatabase(db);
		}
	});

	it('é idempotente ao reaplicar migrações', () => {
		const path = join(mkdtempSync(join(tmpdir(), 'gtdone-')), 'test.db');
		const db = openDatabase(path);
		closeDatabase(db);
		const reopened = openDatabase(path);
		try {
			expect(currentVersion(reopened)).toBe(20);
			const rows = reopened
				.prepare('SELECT COUNT(*) AS c FROM schema_migrations')
				.get() as { c: number };
			expect(Number(rows.c)).toBe(20);
		} finally {
			closeDatabase(reopened);
		}
	});

	it('habilita chaves estrangeiras', () => {
		const db = freshDb();
		try {
			const fkOn = db;
			expect(fkOn).toBeTruthy();
			const row = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
			expect(Number(row.foreign_keys)).toBe(1);
		} finally {
			closeDatabase(db);
		}
	});

	it('usa WAL', () => {
		const db = freshDb();
		try {
			const row = db.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
			expect(String(row.journal_mode).toLowerCase()).toBe('wal');
		} finally {
			closeDatabase(db);
		}
	});
});

describe('schema v1', () => {
	it('cria as tabelas principais', () => {
		const db = freshDb();
		try {
			const tables = (
				db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as {
					name: string;
				}[]
			).map((r) => r.name);

			for (const t of [
				'users',
				'sessions',
				'areas',
				'tags',
				'contacts',
				'projects',
				'items',
				'item_tags',
				'project_tags',
				'checklist_items',
				'recurrences',
				'settings',
				'schema_migrations'
			]) {
				expect(tables).toContain(t);
			}
			// A v17 removeu a tabela morta item_contacts.
			expect(tables).not.toContain('item_contacts');
		} finally {
			closeDatabase(db);
		}
	});

	it('respeita o CHECK de estado do item', () => {
		const db = freshDb();
		try {
			const now = Date.now();
			expect(() =>
				db
					.prepare(
						"INSERT INTO items (title, state, created_at, updated_at) VALUES ('x', 'invalido', ?, ?)"
					)
					.run(now, now)
			).toThrow();
		} finally {
			closeDatabase(db);
		}
	});

	it('apaga tags órfãs de item com ON DELETE CASCADE', () => {
		const db = freshDb();
		try {
			const now = Date.now();
			db.prepare(
				"INSERT INTO items (title, state, created_at, updated_at) VALUES ('t', 'inbox', ?, ?)"
			).run(now, now);
			db.prepare(
				'INSERT INTO tags (name, created_at, updated_at) VALUES (\'@casa\', ?, ?)'
			).run(now, now);
			db.prepare(
				'INSERT INTO item_tags (item_id, tag_id) SELECT i.id, t.id FROM items i, tags t LIMIT 1'
			).run();
			db.prepare('DELETE FROM items').run();
			const count = db.prepare('SELECT COUNT(*) AS c FROM item_tags').get() as { c: number };
			expect(Number(count.c)).toBe(0);
		} finally {
			closeDatabase(db);
		}
	});
});
