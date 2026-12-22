import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// O getDb é lazy e guarda a conexão no módulo: o banco deste arquivo precisa
// existir antes da primeira chamada (nenhum import chama getDb no topo).
const dir = mkdtempSync(join(tmpdir(), 'gtdone-settings-'));
process.env.GTDONE_DB_PATH = join(dir, 'test.db');

import { actions } from './+page.server.ts';
import { getDb } from '#lib/server/db.ts';
import { closeDatabase } from '#lib/db/client.ts';
import { getSetting } from '#lib/gtd/organize.ts';

type SaveEvent = Parameters<typeof actions.save>[0];

// A action save só usa request.formData().
function fakeEv(fields: Record<string, string | number>): SaveEvent {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
	return { request: { formData: async () => fd } } as unknown as SaveEvent;
}

afterAll(() => closeDatabase(getDb()));

describe('action save (Preferências › Dados)', () => {
	it('preferência inválida aborta sem aplicar a retenção (tudo-ou-nada)', async () => {
		const db = getDb();
		const res = (await actions.save(fakeEv({ retentionDays: 7, theme: 'nope' }))) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		expect(getSetting(db, 'logbook.retentionDays')).toBeNull();
	});

	it('retenção inválida aborta antes de gravar qualquer coisa', async () => {
		const db = getDb();
		const res = (await actions.save(fakeEv({ retentionDays: -1, theme: 'dark' }))) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		expect(getSetting(db, 'logbook.retentionDays')).toBeNull();
		expect(getSetting(db, 'pref.theme')).toBeNull();
	});

	it('retenções e preferências válidas gravam juntas', async () => {
		const db = getDb();
		const res = (await actions.save(fakeEv({ retentionDays: 7, trashRetentionDays: 15 }))) as { ok?: boolean };
		expect(res.ok).toBe(true);
		expect(getSetting(db, 'logbook.retentionDays')).toBe('7');
		expect(getSetting(db, 'trash.retentionDays')).toBe('15');
	});
});
