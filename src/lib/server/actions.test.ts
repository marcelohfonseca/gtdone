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
import { captureItem, getItem, listItems, NO_FILTER } from '#lib/gtd/items.ts';
import { boardView, createBoard } from '#lib/gtd/kanban.ts';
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

describe('transações das actions: cadastros não ficam órfãos', () => {
	it('edit que falha (item na lixeira) não deixa a área da tag criada', async () => {
		const db = getDb();
		await appActions.capture(fakeEv({ title: 'edit tx lixeira' }, {}));
		const item = listItems(db, 'inbox').find((i) => i.title === 'edit tx lixeira')!;
		await appActions.trash(fakeEv({ id: item.id }, {}));
		const res = (await appActions.edit(fakeEv({ id: item.id, tags: '!Área edit-órfã' }, {}))) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		expect(listNamed(db, 'areas').find((a) => a.name === 'Área edit-órfã')).toBeUndefined();
	});

	it('updateProject que falha (estado inválido) não deixa a área da tag criada', async () => {
		const db = getDb();
		let pid = 0;
		try {
			await appActions.createProject(fakeEv({ name: 'Projeto tx' }, {}));
		} catch (e) {
			pid = Number((e as { location?: string }).location?.split('/').pop());
		}
		expect(pid).toBeGreaterThan(0);
		const res = (await appActions.updateProject(
			fakeEv({ id: pid, name: 'Projeto tx', tags: '!Área proj-órfã', state: 'nope' }, {})
		)) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		expect(listNamed(db, 'areas').find((a) => a.name === 'Área proj-órfã')).toBeUndefined();
	});

	it('createGoal que falha (nome vazio) não deixa a área da tag criada', async () => {
		const db = getDb();
		const res = (await appActions.createGoal(fakeEv({ name: '', tags: '!Área objetivo-órfã' }, {}))) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		expect(listNamed(db, 'areas').find((a) => a.name === 'Área objetivo-órfã')).toBeUndefined();
	});

	it('boardMove com ordem inválida não deixa o cartão meio movido', async () => {
		const db = getDb();
		const today = startOfTodayUtc();
		const b = createBoard(db, { name: 'Quadro tx' });
		const item = captureItem(db, { title: 'item board tx', state: 'later' }, today);
		const res = (await appActions.boardMove(
			fakeEv({ boardId: b, itemId: item, column: 'next', order: `999999,${item}` }, {})
		)) as {
			status?: number;
			data?: { error?: string };
		};
		expect(res.data?.error).toBeTruthy();
		// moveCard teve sucesso, mas a reordenação falhou: a transação desfaz o movimento.
		expect(getItem(db, item).state).toBe('later');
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

describe('action boardMove (ordenação manual)', () => {
	it('reordena coluna personalizada com cartões ainda não distribuídos', async () => {
		const db = getDb();
		const today = startOfTodayUtc();
		const b = createBoard(db, { name: 'Quadro C', groupBy: 'custom' });
		const a = captureItem(db, { title: 'Alfa', state: 'next' }, today);
		const c = captureItem(db, { title: 'Bravo', state: 'next' }, today);
		const names = { none: 'Nenhum' };
		const titles = () =>
			boardView(db, b, NO_FILTER, today, names).columns[0].items.map((i) => i.title);
		// O banco deste arquivo acumula itens de outros testes: a primeira coluna
		// de um quadro personalizado mostra todos os soltos — comparar posições.
		expect(titles().indexOf('Alfa')).toBeLessThan(titles().indexOf('Bravo'));
		const first = boardView(db, b, NO_FILTER, today, names).columns[0];
		const res = (await appActions.boardMove(
			fakeEv({ boardId: b, itemId: a, column: String(first.id), order: `${c},${a}` }, {})
		)) as { ok?: boolean };
		expect(res.ok).toBe(true);
		expect(titles().indexOf('Bravo')).toBeLessThan(titles().indexOf('Alfa'));
	});

	it('item desviado pelo resolveState (início futuro) sai da ordem sem erro', async () => {
		const db = getDb();
		const today = startOfTodayUtc();
		const b = createBoard(db, { name: 'Quadro S' });
		const f = captureItem(db, { title: 'Futuro longínquo', state: 'later' }, today);
		// Início futuro pela porta de trás: na captura, resolveState agendaria.
		db.prepare('UPDATE items SET starts_at = ? WHERE id = ?').run(Date.UTC(2030, 0, 1), f);
		const n1 = captureItem(db, { title: 'Nova um', state: 'next' }, today);
		// Arrasta o item com início futuro sobre "Nova um" na coluna Próximas:
		// o move desvia para Agendadas e a action o filtra da ordem, sem "itens inválidos".
		const res = (await appActions.boardMove(
			fakeEv({ boardId: b, itemId: f, column: 'next', order: `${f},${n1}` }, {})
		)) as { ok?: boolean };
		expect(res.ok).toBe(true);
		expect(getItem(db, f).state).toBe('scheduled');
	});
});
