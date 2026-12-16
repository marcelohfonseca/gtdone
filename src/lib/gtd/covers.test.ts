import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations, currentVersion } from '#lib/db/migrations.ts';
import { createProject, deleteProjectPermanently, trashProject } from './projects.ts';
import { createGoal, deleteGoal } from './goals.ts';
import {
	getCoverMeta,
	getCover,
	removeCover,
	setCover,
	COVER_MAX_BYTES
} from './covers.ts';

const TODAY = Date.UTC(2026, 0, 1);

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

const PNG_1PX =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('covers', () => {
	it('as migrações 12 e 13 criam covers e goal_covers', () => {
		const db = memDb();
		try {
			expect(currentVersion(db)).toBe(15);
			const tables = (
				db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {
					name: string;
				}[]
			).map((r) => r.name);
			expect(tables).toContain('covers');
			expect(tables).toContain('goal_covers');
		} finally {
			db.close();
		}
	});

	it('define, lê, substitui e remove a capa de um projeto', () => {
		const db = memDb();
		try {
			const id = createProject(db, { name: 'Site pessoal' }, TODAY);
			expect(getCoverMeta(db, 'project', id)).toBeNull();

			setCover(db, 'project', id, 'image/png', Buffer.from(PNG_1PX, 'base64'));
			let meta = getCoverMeta(db, 'project', id);
			expect(meta?.mime).toBe('image/png');
			expect(getCover(db, 'project', id)?.bytes).toEqual(Buffer.from(PNG_1PX, 'base64'));

			setCover(db, 'project', id, 'image/jpeg', Buffer.from(PNG_1PX, 'base64'));
			meta = getCoverMeta(db, 'project', id);
			expect(meta?.mime).toBe('image/jpeg');

			removeCover(db, 'project', id);
			expect(getCoverMeta(db, 'project', id)).toBeNull();
			expect(getCover(db, 'project', id)).toBeNull();
		} finally {
			db.close();
		}
	});

	it('define, lê e remove a capa de um objetivo', () => {
		const db = memDb();
		try {
			const id = createGoal(db, { name: 'Aprender violão' });
			expect(getCoverMeta(db, 'goal', id)).toBeNull();

			setCover(db, 'goal', id, 'image/webp', Buffer.from(PNG_1PX, 'base64'));
			expect(getCoverMeta(db, 'goal', id)?.mime).toBe('image/webp');
			expect(getCover(db, 'goal', id)?.bytes).toEqual(Buffer.from(PNG_1PX, 'base64'));

			removeCover(db, 'goal', id);
			expect(getCoverMeta(db, 'goal', id)).toBeNull();
		} finally {
			db.close();
		}
	});

	it('rejeita mime, tamanho e tipo de dono inválidos', () => {
		const db = memDb();
		try {
			const id = createProject(db, { name: 'Lançamento' }, TODAY);
			expect(() => setCover(db, 'project', id, 'image/svg+xml', Buffer.from('x'))).toThrow();
			expect(() => setCover(db, 'project', id, 'image/png', new Uint8Array(0))).toThrow();
			expect(() =>
				setCover(db, 'project', id, 'image/png', new Uint8Array(COVER_MAX_BYTES + 1))
			).toThrow();
			// O guard de kind é defesa em profundidade: o cast exercita o caminho inválido em runtime.
			expect(() =>
				setCover(db, 'team' as unknown as 'project', id, 'image/png', Buffer.from('x'))
			).toThrow(/tipo de capa/);
			expect(getCoverMeta(db, 'project', id)).toBeNull();
		} finally {
			db.close();
		}
	});

	it('capa de dono inexistente dá 404', () => {
		const db = memDb();
		try {
			expect(() => setCover(db, 'project', 999, 'image/png', Buffer.from('x'))).toThrow(/projeto/);
			expect(() => setCover(db, 'goal', 999, 'image/png', Buffer.from('x'))).toThrow(/objetivo/);
		} finally {
			db.close();
		}
	});

	it('capa acompanha o dono na exclusão definitiva (cascade)', () => {
		const db = memDb();
		try {
			const pid = createProject(db, { name: 'Temporário' }, TODAY);
			setCover(db, 'project', pid, 'image/png', Buffer.from(PNG_1PX, 'base64'));
			trashProject(db, pid);
			// A capa sobrevive na lixeira (projeto restaurável)...
			expect(getCoverMeta(db, 'project', pid)?.mime).toBe('image/png');
			deleteProjectPermanently(db, pid);
			expect(getCoverMeta(db, 'project', pid)).toBeNull();

			const gid = createGoal(db, { name: 'Efêmero' });
			setCover(db, 'goal', gid, 'image/png', Buffer.from(PNG_1PX, 'base64'));
			deleteGoal(db, gid);
			expect(getCoverMeta(db, 'goal', gid)).toBeNull();
		} finally {
			db.close();
		}
	});
});
