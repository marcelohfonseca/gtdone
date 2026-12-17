import { describe, it, expect, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import { ensureDigestScheduler } from './digest-scheduler.ts';

type Runtime = typeof globalThis & { __gtdoneDigestTimer?: NodeJS.Timeout };

afterEach(() => {
	const runtime = globalThis as Runtime;
	if (runtime.__gtdoneDigestTimer) clearInterval(runtime.__gtdoneDigestTimer);
	delete runtime.__gtdoneDigestTimer;
	vi.useRealTimers();
	delete process.env.GTDONE_SMTP_URL;
	delete process.env.GTDONE_MAIL_FROM;
});

describe('agendador do email do Foco', () => {
	it('cria o timer uma única vez e o tick sem SMTP configurado não lança', () => {
		vi.useFakeTimers();
		const db = new DatabaseSync(':memory:');
		runMigrations(db);
		ensureDigestScheduler(db);
		const runtime = globalThis as Runtime;
		const first = runtime.__gtdoneDigestTimer;
		expect(first).toBeTruthy();
		// idempotente: a segunda chamada não substitui o timer
		ensureDigestScheduler(db);
		expect(runtime.__gtdoneDigestTimer).toBe(first);
		// sem SMTP configurado, os ticks passam sem tocar no envio
		expect(() => vi.advanceTimersByTime(5 * 60_000)).not.toThrow();
	});
});
