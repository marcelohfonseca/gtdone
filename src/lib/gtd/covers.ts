import type { DatabaseSync } from 'node:sqlite';
import { GtdError } from './core.ts';

// Capa (imagem opcional de cabeçalho), 1:1 com o dono — projeto ou objetivo.
// Os bytes ficam no banco como base64 (TEXT) para acompanharem backup, exportação
// e importação; a capa padrão é um asset embutido (static/cover-default.svg).
export const COVER_MAX_BYTES = 2 * 1024 * 1024;
export const COVER_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export type CoverKind = 'project' | 'goal';

const TABLES: Record<CoverKind, { table: string; owner: string; key: string }> = {
	project: { table: 'covers', owner: 'projects', key: 'project_id' },
	goal: { table: 'goal_covers', owner: 'goals', key: 'goal_id' }
};

function cfg(kind: string): { table: string; owner: string; key: string } {
	const c = (TABLES as Record<string, { table: string; owner: string; key: string }>)[kind];
	if (!c) throw new GtdError('tipo de capa inválido');
	return c;
}

export type CoverMeta = { mime: string; updatedAt: number };

function ownerId(db: DatabaseSync, c: { owner: string; key: string }, id: number): number {
	const row = db.prepare(`SELECT id FROM ${c.owner} WHERE id = ?`).get(id) as
		| { id: number }
		| undefined;
	if (!row) throw new GtdError(`${c.owner === 'goals' ? 'objetivo' : 'projeto'} não encontrado`, 404);
	return Number(row.id);
}

export function getCoverMeta(db: DatabaseSync, kind: CoverKind, id: number): CoverMeta | null {
	const c = cfg(kind);
	const row = db
		.prepare(`SELECT mime, updated_at FROM ${c.table} WHERE ${c.key} = ?`)
		.get(id) as { mime: string; updated_at: number } | undefined;
	return row ? { mime: String(row.mime), updatedAt: Number(row.updated_at) } : null;
}

// Donos que têm capa própria → updated_at (versão para o cache-bust), sem carregar os bytes.
export function coverVersions(db: DatabaseSync, kind: CoverKind): Map<number, number> {
	const c = cfg(kind);
	return new Map(
		db
			.prepare(`SELECT ${c.key} AS id, updated_at FROM ${c.table}`)
			.all()
			.map((r) => [Number(r.id), Number(r.updated_at)] as const)
	);
}

export function getCover(
	db: DatabaseSync,
	kind: CoverKind,
	id: number
): { mime: string; bytes: Uint8Array } | null {
	const c = cfg(kind);
	const row = db
		.prepare(`SELECT mime, data FROM ${c.table} WHERE ${c.key} = ?`)
		.get(id) as { mime: string; data: string } | undefined;
	return row ? { mime: String(row.mime), bytes: Buffer.from(String(row.data), 'base64') } : null;
}

export function setCover(db: DatabaseSync, kind: CoverKind, id: number, mime: string, bytes: Uint8Array) {
	const c = cfg(kind);
	const oid = ownerId(db, c, id);
	const type = String(mime).toLowerCase();
	if (!COVER_MIME.has(type)) throw new GtdError('formato de capa não suportado (use JPG, PNG, WebP ou GIF)');
	if (bytes.byteLength === 0) throw new GtdError('arquivo de capa vazio');
	if (bytes.byteLength > COVER_MAX_BYTES) {
		// Prefixo com ':' para o dicionário EN casar mesmo se o limite mudar.
		throw new GtdError(`capa muito grande (máximo de: ${Math.floor(COVER_MAX_BYTES / (1024 * 1024))} MB)`);
	}
	db.prepare(
		`INSERT INTO ${c.table} (${c.key}, mime, data, updated_at) VALUES (?, ?, ?, ?)
		 ON CONFLICT(${c.key}) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`
	).run(oid, type, Buffer.from(bytes).toString('base64'), Date.now());
}

export function removeCover(db: DatabaseSync, kind: CoverKind, id: number) {
	const c = cfg(kind);
	db.prepare(`DELETE FROM ${c.table} WHERE ${c.key} = ?`).run(id);
}
