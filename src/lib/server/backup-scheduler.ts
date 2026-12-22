import { join, dirname } from 'node:path';
import type { Database } from '#lib/db/client.ts';
import { backupDatabase } from '#lib/db/backup.ts';
import { log } from '#lib/server/log.ts';
import { getDatabasePath } from '#lib/server/db.ts';

export const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

// Só a mensagem do erro, como o handleError em hooks.server.ts: nada sensível.
const logBackupFailure = (error: unknown): void => {
	log('error', 'backup.failed', {
		message: error instanceof Error ? error.message : 'erro desconhecido'
	});
};

export type BackupSchedulerOptions = {
	db: Database;
	backupDir: string;
	keep: number;
	intervalMs?: number;
	onError?: (error: unknown) => void;
};

export function startBackupScheduler(options: BackupSchedulerOptions): () => void {
	const run = () => {
		try {
			const r = backupDatabase(options.db, { backupDir: options.backupDir, keep: options.keep });
			log('info', 'backup.ok', { file: r.path, removed: r.removed.length });
		} catch (error) {
			(options.onError ?? logBackupFailure)(error);
		}
	};

	run();
	const timer = setInterval(run, options.intervalMs ?? BACKUP_INTERVAL_MS);
	timer.unref();
	return () => clearInterval(timer);
}

export function getBackupDir(): string {
	return process.env.GTDONE_BACKUP_DIR ?? join(dirname(getDatabasePath()), 'backups');
}

export function ensureBackupScheduler(db: Database): void {
	const runtime = globalThis as typeof globalThis & {
		__gtdoneBackupSchedulerStop?: () => void;
	};
	if (runtime.__gtdoneBackupSchedulerStop) return;

	const keep = Number.parseInt(process.env.GTDONE_BACKUP_KEEP ?? '7', 10);
	runtime.__gtdoneBackupSchedulerStop = startBackupScheduler({
		db,
		backupDir: getBackupDir(),
		keep: Number.isFinite(keep) ? Math.max(1, keep) : 7,
		onError: logBackupFailure
	});
}
