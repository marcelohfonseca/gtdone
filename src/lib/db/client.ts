import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.ts';

export type Database = DatabaseSync;

// Transação nest-safe: dentro de outra transação apenas executa; fora, embrulha
// com rollback antes do rethrow. Sem dependências de domínio, então auth/organize
// importam daqui sem criar ciclos (items.ts re-exporta).
export function tx<T>(db: DatabaseSync, fn: () => T): T {
	if (db.isTransaction) return fn();
	db.exec('BEGIN;');
	try {
		const r = fn();
		db.exec('COMMIT;');
		return r;
	} catch (e) {
		db.exec('ROLLBACK;');
		throw e;
	}
}

export function openDatabase(path: string): Database {
	const db = new DatabaseSync(path);
	db.exec('PRAGMA journal_mode = WAL;');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

export function closeDatabase(db: Database): void {
	db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
	db.close();
}
