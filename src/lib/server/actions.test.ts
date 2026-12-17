import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RequestEvent } from '@sveltejs/kit';

// O getDb é lazy e guarda a conexão no módulo: o banco deste arquivo precisa
// existir antes da primeira chamada (nenhum import chama getDb no topo).
const dir = mkdtempSync(join(tmpdir(), 'gtdone-actions-'));
process.env.GTDONE_DB_PATH = join(dir, 'test.db');

import { AREA_COOKIE, appActions } from './actions.ts';
import { getDb } from './db.ts';
import { closeDatabase } from '#lib/db/client.ts';
import { listItems } from '#lib/gtd/items.ts';
import { createNamed, listNamed } from '#lib/gtd/organize.ts';
import { savePreferences } from '#lib/gtd/preferences.ts';

// O handler da action só usa request.formData() e cookies.get().
function fakeEv(fields: Record<string, string>, cookies: Record<string, string>) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	return {
		request: { formData: async () => fd },
		cookies: { get: (k: string) => cookies[k] }
	} as unknown as RequestEvent;
}

afterAll(() => closeDatabase(getDb()));

describe('action capture', () => {
	it('mantém a Entrada sem classificação por padrão e aplica a área com "Inbox e áreas"', async () => {
		const db = getDb();
		const area = createNamed(db, 'areas', 'Casa');
		const cookie = { [AREA_COOKIE]: String(area) };

		await appActions.capture(fakeEv({ title: 'sem área' }, cookie));
		expect(listItems(db, 'inbox').find((i) => i.title === 'sem área')?.areaId).toBeNull();

		savePreferences(db, { inboxArea: 'assign' });
		await appActions.capture(fakeEv({ title: 'com área' }, cookie));
		expect(listItems(db, 'inbox').find((i) => i.title === 'com área')?.areaId).toBe(area);
	});

	it('área do cookie que não existe mais é ignorada', async () => {
		const db = getDb();
		await appActions.capture(fakeEv({ title: 'órfã' }, { [AREA_COOKIE]: '999' }));
		expect(listItems(db, 'inbox').find((i) => i.title === 'órfã')?.areaId).toBeNull();
	});

	it('captura que falha não deixa cadastro órfão (transação)', async () => {
		const db = getDb();
		const res = (await appActions.capture(fakeEv({ title: 'x', tags: '!Nova área, #ctx', state: 'nope' }, {}))) as {
			status?: number;
			data?: { error?: string };
		};
		// estado inválido → fail; área e tag criadas na leitura das tags não persistem
		expect(res.data?.error).toBeTruthy();
		expect(listNamed(db, 'areas').find((a) => a.name === 'Nova área')).toBeUndefined();
		expect(listNamed(db, 'tags').find((t) => t.name === 'ctx')).toBeUndefined();
	});
});
