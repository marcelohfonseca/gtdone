import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RequestEvent } from '@sveltejs/kit';

// O getDb é lazy e guarda a conexão no módulo: o banco deste arquivo precisa
// existir antes da primeira chamada (nenhum import chama getDb no topo).
const dir = mkdtempSync(join(tmpdir(), 'gtdone-actions-'));
process.env.GTDONE_DB_PATH = join(dir, 'test.db');

import { AREA_COOKIE, appActions, areaFilterAllows, loadViewFilter } from './actions.ts';
import type { Cookies } from '@sveltejs/kit';
import { getDb } from './db.ts';
import { closeDatabase } from '#lib/db/client.ts';
import { startOfTodayUtc } from '#lib/gtd/core.ts';
import { listItems } from '#lib/gtd/items.ts';
import { listProjects } from '#lib/gtd/projects.ts';
import { createNamed, listNamed } from '#lib/gtd/organize.ts';
import { loadPreferences, savePreferences } from '#lib/gtd/preferences.ts';

// O handler da action só usa request.formData() e cookies.get().
function fakeEv(fields: Record<string, string | number>, cookies: Record<string, string>) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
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

	it('quick add aplica área existente, urgência e prazo do título', async () => {
		const db = getDb();
		const area = createNamed(db, 'areas', 'QuickArea');
		await appActions.capture(fakeEv({ title: 'Ligar !QuickArea #ctx amanhã', quick: '1' }, {}));
		const item = listItems(db, 'inbox').find((i) => i.title === 'Ligar');
		expect(item).toBeTruthy();
		expect(item).toMatchObject({ areaId: area, tags: ['ctx'] });
		expect(item!.dueAt).toBe(startOfTodayUtc() + 86_400_000);

		await appActions.capture(fakeEv({ title: 'Urgente !alta', quick: '1' }, {}));
		const star = listItems(db, 'inbox').find((i) => i.title === 'Urgente');
		expect(star?.starred).toBe(true);
		expect(star?.areaId).toBeNull(); // "!alta" sem área com esse nome = urgência, não área
	});
});

describe('filtros de área e listas', () => {
	it('areaFilterAllows segue a semântica do cookie', () => {
		expect(areaFilterAllows(undefined, 7, [1, 2])).toBe(true);
		expect(areaFilterAllows('', 7, [1, 2])).toBe(true);
		expect(areaFilterAllows('none', null, [1, 2])).toBe(true);
		expect(areaFilterAllows('none', 1, [1, 2])).toBe(false);
		expect(areaFilterAllows('2', 2, [1, 2])).toBe(true);
		expect(areaFilterAllows('2', 1, [1, 2])).toBe(false);
		// id que não existe mais: sem filtro, a página segue visível
		expect(areaFilterAllows('999', 1, [1, 2])).toBe(true);
	});

	it('loadViewFilter lê o cookie e os query params com validação', () => {
		const areas = [1, 2];
		const cookies = (v: string | undefined) => ({ get: () => v }) as unknown as Cookies;
		const url = (q: string) => new URL(`http://x/inbox${q}`);

		expect(loadViewFilter(cookies('2'), url(''), areas)).toMatchObject({ area: 2, tagId: null, energy: null });
		expect(loadViewFilter(cookies('99'), url(''), areas).area).toBeNull();
		expect(loadViewFilter(cookies('none'), url(''), areas).area).toBe('none');

		const f = loadViewFilter(cookies(undefined), url('?energy=high&due=week&sort=due&time=45&tag=3&contact=4&project=5&from=2026-06-01'), areas);
		expect(f).toMatchObject({ energy: 'high', due: 'week', sort: 'due', maxMinutes: 45, tagId: 3, contactId: 4, projectId: 5 });
		expect(f.startFrom).toBe(Date.UTC(2026, 5, 1));

		// valores forjados caem em null
		expect(loadViewFilter(cookies(undefined), url('?energy=x&due=x&time=x&tag=x'), areas)).toMatchObject({
			energy: null,
			due: null,
			maxMinutes: null,
			tagId: null
		});

		const p = loadViewFilter(cookies('1'), url(''), areas, {
			...loadPreferences(getDb()),
			unassignedUnderFilter: 'visible',
			weekStart: 'sunday'
		});
		expect(p.includeUnassigned).toBe(true);
		expect(p.weekStart).toBe(0);
	});
});

describe('actions de projeto e área', () => {
	it('updateProject completa com as ações quando pedido e reabre', async () => {
		const db = getDb();
		let id = 0;
		try {
			await appActions.createProject(fakeEv({ name: 'Projeto de ações' }, {}));
		} catch (e) {
			id = Number((e as { location?: string }).location?.split('/').pop());
		}
		expect(id).toBeGreaterThan(0);
		const pid = id;

		await appActions.capture(fakeEv({ title: 'aberta', state: 'next', projectId: pid }, {}));
		await appActions.updateProject(fakeEv({ id: pid, complete: '1', items: '1' }, {}));
		const p = listProjects(db, ['completed'])[0];
		expect(p.state).toBe('completed');
		expect(listItems(db, 'next')).toHaveLength(0);

		await appActions.updateProject(fakeEv({ id: pid, reopen: '1' }, {}));
		expect(listProjects(db, ['completed'])).toHaveLength(0);
		expect(listItems(db, 'next')).toHaveLength(1);
	});

	it('setArea grava o cookie com os atributos de sessão', async () => {
		const setCalls: [string, string][] = [];
		const fd = new FormData();
		fd.set('area', '3');
		const ev = {
			request: { formData: async () => fd },
			cookies: {
				get: () => undefined,
				set: (name: string, value: string) => void setCalls.push([name, value])
			},
			url: new URL('http://x/inbox')
		} as unknown as RequestEvent;
		const res = (await appActions.setArea(ev)) as { ok?: boolean };
		expect(res.ok).toBe(true);
		expect(setCalls[0]).toEqual(['gtdone_area', '3']);
	});
});
