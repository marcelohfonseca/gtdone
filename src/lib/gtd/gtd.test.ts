import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import {
	captureItem,
	completeItem,
	countItems,
	countList,
	getItem,
	listItems,
	moveItem,
	reorderItems,
	restoreItem,
	searchItems,
	setKind,
	trashItem,
	updateItem,
	activateScheduled,
	bulkApply,
	deleteItemPermanently,
	emptyTrash,
	purgeLogbook,
	purgeTrash,
	addChecklistEntry,
	toggleChecklistEntry,
	duplicateItem,
	listReferences
} from './items.ts';
import { getGoal, goalFromItem } from './goals.ts';
import { loadPreferences, savePreferences } from './preferences.ts';
import { trashProject, restoreProject, createProject, getProject, listProjects, projectFromItem, reopenProject, completeProject, updateProject, alignProjectArea, divergentItemAreas, deleteProjectPermanently, activateScheduledProjects } from './projects.ts';
import { createNamed, deleteNamed, listNamed, convertNamed, parseTagNames, renameNamed, setNamedColor, resolveTagField, createSomedayCategory } from './organize.ts';
import { GtdError, parseDateInput, advanceDate, parseRecurrence } from './core.ts';

const TODAY = Date.UTC(2025, 5, 10);
const DAY = 86_400_000;

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

describe('migração v3', () => {
	it('preserva itens, tags e projetos ao recriar as tabelas', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		runMigrations(db, 2);
		const now = Date.now();
		db.prepare(
			"INSERT INTO projects (name, state, created_at, updated_at) VALUES ('P', 'active', ?, ?)"
		).run(now, now);
		db.prepare(
			"INSERT INTO items (title, state, project_id, created_at, updated_at) VALUES ('A', 'next', 1, ?, ?)"
		).run(now, now);
		db.prepare("INSERT INTO tags (name, created_at, updated_at) VALUES ('t', ?, ?)").run(now, now);
		db.prepare('INSERT INTO item_tags (item_id, tag_id) VALUES (1, 1)').run();
		runMigrations(db);
		expect(getItem(db, 1)).toMatchObject({ title: 'A', projectName: 'P', tags: ['t'] });
		expect(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1);
	});
});

describe('migração v18', () => {
	it('converte as cores fixas do seletor antigo em matizes nomeadas; hex personalizado fica', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		runMigrations(db, 17);
		const now = Date.now();
		const insArea = db.prepare('INSERT INTO areas (name, color, position, created_at, updated_at) VALUES (?, ?, 0, ?, ?)');
		insArea.run('Azul', '#3e63dd', now, now);
		insArea.run('Vermelho', '#e5484d', now, now);
		insArea.run('Personal', '#123456', now, now);
		db.prepare('INSERT INTO tags (name, color, created_at, updated_at) VALUES (?, ?, ?, ?)').run('t', '#8e4ec6', now, now);
		db.prepare('INSERT INTO contacts (name, color, created_at, updated_at) VALUES (?, ?, ?, ?)').run('c', '#30a46c', now, now);
		runMigrations(db);
		expect(db.prepare('SELECT name, color FROM areas ORDER BY id').all()).toEqual([
			{ name: 'Azul', color: 'blue' },
			{ name: 'Vermelho', color: 'red' },
			{ name: 'Personal', color: '#123456' }
		]);
		expect(db.prepare('SELECT color FROM tags').get()).toEqual({ color: 'purple' });
		expect(db.prepare('SELECT color FROM contacts').get()).toEqual({ color: 'green' });
	});
});

describe('itens', () => {
	it('captura na caixa de entrada e move entre listas', () => {
		const db = memDb();
		const id = captureItem(db, { title: '  Ligar  ', tags: '#casa, casa, Rua' }, TODAY);
		expect(getItem(db, id)).toMatchObject({ title: 'Ligar', state: 'inbox', tags: ['Rua', 'casa'] });
		moveItem(db, id, 'later', TODAY);
		expect(listItems(db, 'later')).toHaveLength(1);
		expect(listItems(db, 'inbox')).toHaveLength(0);
		expect(() => captureItem(db, { title: ' ' }, TODAY)).toThrow(GtdError);
	});

	it('agenda por data: futura fica agendada, vencida vira próxima', () => {
		const db = memDb();
		expect(() => captureItem(db, { title: 'x', state: 'scheduled' }, TODAY)).toThrow(GtdError);
		const id = captureItem(db, { title: 'x', state: 'scheduled', startsAt: TODAY + 3 * DAY }, TODAY);
		expect(getItem(db, id).state).toBe('scheduled');
		activateScheduled(db, TODAY + 3 * DAY);
		expect(getItem(db, id).state).toBe('next');
		const n = captureItem(db, { title: 'n', state: 'next', startsAt: TODAY + DAY }, TODAY);
		expect(getItem(db, n).state).toBe('scheduled');
	});

	it('conclui, descarta e restaura para a lista anterior', () => {
		const db = memDb();
		const id = captureItem(db, { title: 'a', state: 'waiting' }, TODAY);
		completeItem(db, id);
		expect(listItems(db, 'logbook')).toHaveLength(1);
		expect(() => updateItem(db, id, { title: 'b' }, TODAY)).toThrow(GtdError);
		restoreItem(db, id, TODAY);
		expect(getItem(db, id)).toMatchObject({ state: 'waiting', completedAt: null });
		trashItem(db, id);
		expect(listItems(db, 'trash')).toHaveLength(1);
		restoreItem(db, id, TODAY);
		expect(getItem(db, id).state).toBe('waiting');
	});

	it('Foco lista estrelas e esconde ações de projetos inativos', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		const a = captureItem(db, { title: 'a', state: 'next', starred: true, projectId: p }, TODAY);
		captureItem(db, { title: 'b', state: 'next' }, TODAY);
		expect(listItems(db, 'focus').map((i) => i.id)).toEqual([a]);
		updateProject(db, p, { state: 'someday' }, TODAY);
		expect(listItems(db, 'focus')).toHaveLength(0);
		expect(listItems(db, 'next')).toHaveLength(1);
		expect(countItems(db, { area: null, tagId: null }, TODAY).focus).toBe(0);
	});

	it('filtra por área (herdada do projeto) e por tag', () => {
		const db = memDb();
		const area = createNamed(db, 'areas', 'Casa');
		const p = createProject(db, { name: 'P', areaId: area }, TODAY);
		const a = captureItem(db, { title: 'a', state: 'next', projectId: p, tags: 'x' }, TODAY);
		captureItem(db, { title: 'b', state: 'next' }, TODAY);
		expect(listItems(db, 'next', { area, tagId: null }).map((i) => i.id)).toEqual([a]);
		expect(listItems(db, 'next', { area: 'none', tagId: null })).toHaveLength(1);
		deleteNamed(db, 'areas', area);
		expect(listProjects(db)[0].areaId).toBeNull();
	});

	it('preenche a área própria do item em projeto com área; displayAreaId segue como salvaguarda', () => {
		const db = memDb();
		const casa = createNamed(db, 'areas', 'Casa');
		const trabalho = createNamed(db, 'areas', 'Trabalho');
		const p = createProject(db, { name: 'P', areaId: casa }, TODAY);
		const noProjeto = captureItem(db, { title: 'no projeto', state: 'next', projectId: p }, TODAY);
		const propria = captureItem(db, { title: 'propria', state: 'next', projectId: p, areaId: trabalho }, TODAY);
		const avulsa = captureItem(db, { title: 'avulsa', state: 'next' }, TODAY);
		const byId = new Map(listItems(db, 'next').map((i) => [i.id, i]));
		// A herança vira área própria: a tag do item reflete o que a exibição mostrava.
		expect(byId.get(noProjeto)).toMatchObject({ areaId: casa, displayAreaId: casa });
		expect(byId.get(propria)).toMatchObject({ areaId: trabalho, displayAreaId: trabalho });
		expect(byId.get(avulsa)).toMatchObject({ areaId: null, displayAreaId: null });
	});

	it('reordena e busca escapando curingas; Entrada ordena pela criação', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'a 100%', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next' }, TODAY);
		reorderItems(db, [b, a]);
		expect(listItems(db, 'next').map((i) => i.id)).toEqual([b, a]);
		expect(searchItems(db, '100%').map((i) => i.id)).toEqual([a]);
		expect(searchItems(db, '%')).toHaveLength(1);
		// Entrada é fluxo de captura: mais recente no topo (criação desc).
		const c1 = captureItem(db, { title: 'c1' }, TODAY);
		const c2 = captureItem(db, { title: 'c2' }, TODAY);
		expect(listItems(db, 'inbox').map((i) => i.id)).toEqual([c2, c1]);
	});

	it('filtra a Entrada por intervalo de criação', () => {
		const db = memDb();
		const day = (n: number) => Date.UTC(2026, 0, n);
		const antiga = captureItem(db, { title: 'antiga' }, TODAY);
		const recente = captureItem(db, { title: 'recente' }, TODAY);
		// Criações determinísticas pela porta de trás (capture usa Date.now()).
		const upd = db.prepare('UPDATE items SET created_at = ? WHERE id = ?');
		upd.run(day(1), antiga);
		upd.run(day(5), recente);
		const titles = (filter?: { createdFrom?: number | null; createdTo?: number | null }) =>
			listItems(db, 'inbox', filter ? { area: null, tagId: null, ...filter } : undefined).map((i) => i.title);
		expect(titles()).toEqual(['recente', 'antiga']);
		expect(titles({ createdFrom: day(3) })).toEqual(['recente']);
		expect(titles({ createdTo: day(3) })).toEqual(['antiga']);
		// O "até" fecha o dia (loadViewFilter soma 23:59:59), então o dia 5 entra inteiro.
		expect(titles({ createdFrom: day(3), createdTo: day(5) })).toEqual(['recente']);
	});
});

describe('engajar', () => {
	it('Focus inclui estrelas, tarefas vencidas e próximas para hoje', () => {
		const db = memDb();
		const manual = captureItem(db, { title: 'm', state: 'next', starred: true }, TODAY);
		const late = captureItem(db, { title: 'l', state: 'next', dueAt: TODAY - DAY }, TODAY);
		const todayItem = captureItem(db, { title: 't', state: 'next', dueAt: TODAY }, TODAY);
		captureItem(db, { title: 'futuro', state: 'next', dueAt: TODAY + DAY }, TODAY);
		const waitingLate = captureItem(db, { title: 'espera', state: 'waiting', dueAt: TODAY - DAY }, TODAY);
		const somedayLate = captureItem(db, { title: 'algum dia', state: 'someday', dueAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'referência vencida', kind: 'reference', state: 'someday', dueAt: TODAY - DAY }, TODAY);
		const ids = listItems(db, 'focus', undefined, TODAY).map((i) => i.id);
		expect(ids.sort()).toEqual([manual, late, todayItem, waitingLate, somedayLate].sort());
		expect(countItems(db, { area: null, tagId: null }, TODAY)).toMatchObject({ focus: 5, overdue: 3 });
	});

	it('Focus traz aguardando na data de acompanhar (e só nela)', () => {
		const db = memDb();
		const dueNow = captureItem(db, { title: 'cobrar hoje', state: 'waiting', startsAt: TODAY }, TODAY);
		const duePast = captureItem(db, { title: 'cobrar atrasado', state: 'waiting', startsAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'acompanhar depois', state: 'waiting', startsAt: TODAY + DAY }, TODAY);
		captureItem(db, { title: 'sem data', state: 'waiting' }, TODAY);
		expect(listItems(db, 'waiting')).toHaveLength(4);
		const ids = listItems(db, 'focus', undefined, TODAY).map((i) => i.id).sort();
		expect(ids).toEqual([dueNow, duePast].sort());
		expect(countItems(db, { area: null, tagId: null }, TODAY)).toMatchObject({ focus: 2, overdue: 0 });
	});

	it('combina filtros de energia, tempo, contato, prazo e ordena por prazo', () => {
		const db = memDb();
		const c = createNamed(db, 'contacts', 'Ana');
		const a = captureItem(db, { title: 'a', state: 'next', energy: 'low', minutes: 10, dueAt: TODAY + 5 * DAY }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next', energy: 'high', minutes: 60 }, TODAY);
		const n = captureItem(db, { title: 'n', state: 'next', dueAt: TODAY - DAY, contactId: c }, TODAY);
		const base = { area: null, tagId: null } as const;
		const ids = (f: object) => listItems(db, 'next', { ...base, ...f }, TODAY).map((i) => i.id);
		expect(ids({ energy: 'low' })).toEqual([a]);
		expect(ids({ maxMinutes: 15 }).sort()).toEqual([a, n].sort());
		expect(ids({ contactId: c })).toEqual([n]);
		expect(ids({ due: 'overdue' })).toEqual([n]);
		expect(ids({ due: 'week' }).sort()).toEqual([a, n].sort());
		expect(ids({ sort: 'due' })).toEqual([n, a, b]);
		expect(ids({ energy: 'low', maxMinutes: 5 })).toEqual([]);
	});

	it('busca também por tag e projeto', () => {
		const db = memDb();
		const p = createProject(db, { name: 'Reforma' }, TODAY);
		const a = captureItem(db, { title: 'x', projectId: p }, TODAY);
		const b = captureItem(db, { title: 'y', tags: 'urgente' }, TODAY);
		expect(searchItems(db, 'refor').map((i) => i.id)).toEqual([a]);
		expect(searchItems(db, 'urgen').map((i) => i.id)).toEqual([b]);
	});
});

describe('projetos e encerramento', () => {
	it('move projeto entre ativo, Depois e Algum dia; Algum dia zera as datas', () => {
		const db = memDb();
		const p = createProject(db, {
			name: 'P',
			startsAt: TODAY + DAY,
			dueAt: TODAY + 2 * DAY
		}, TODAY);
		updateProject(db, p, { state: 'later' }, TODAY);
		expect(getProject(db, p, TODAY)).toMatchObject({ state: 'later', startsAt: TODAY + DAY, dueAt: TODAY + 2 * DAY });
		// Sem compromisso atual: entrar em Algum dia zera início e prazo.
		updateProject(db, p, { state: 'someday' }, TODAY);
		expect(getProject(db, p, TODAY)).toMatchObject({ state: 'someday', startsAt: null, dueAt: null });
		updateProject(db, p, { state: 'active' }, TODAY);
		expect(getProject(db, p, TODAY)).toMatchObject({ state: 'active', startsAt: null, dueAt: null });
	});

	it('projeto agendado: exige data futura, vira ativo no dia e sem data volta a ativo', () => {
		const db = memDb();
		expect(() => createProject(db, { name: 'P', state: 'scheduled' }, TODAY)).toThrow('informe a data de início');
		const p = createProject(db, { name: 'P', state: 'scheduled', startsAt: TODAY + DAY }, TODAY);
		expect(getProject(db, p, TODAY).state).toBe('scheduled');
		// no dia, o load do layout ativa o projeto
		activateScheduledProjects(db, TODAY + DAY);
		expect(getProject(db, p, TODAY + DAY).state).toBe('active');
		// agendar sem data não passa; tirar a data de um agendado volta a ativo
		expect(() => updateProject(db, p, { state: 'scheduled', startsAt: null }, TODAY + DAY)).toThrow('informe a data');
		updateProject(db, p, { state: 'scheduled', startsAt: TODAY + 2 * DAY }, TODAY + DAY);
		updateProject(db, p, { state: 'active', startsAt: null }, TODAY + DAY);
		expect(getProject(db, p, TODAY + DAY)).toMatchObject({ state: 'active', startsAt: null });
	});

	it('conta apenas tarefas abertas e vencidas por projeto', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		captureItem(db, { title: 'atrasada', state: 'next', projectId: p, dueAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'aguardando atrasada', state: 'waiting', projectId: p, dueAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'vence hoje', state: 'next', projectId: p, dueAt: TODAY }, TODAY);
		captureItem(db, { title: 'referência atrasada', kind: 'reference', projectId: p, dueAt: TODAY - DAY }, TODAY);
		const done = captureItem(db, { title: 'concluída atrasada', state: 'next', projectId: p, dueAt: TODAY - DAY }, TODAY);
		completeItem(db, done);
		expect(listProjects(db, ['active'], undefined, TODAY)[0].overdueCount).toBe(2);
	});

	it('alinha a área do projeto e das ações divergentes, poupando as que herdam', () => {
		const db = memDb();
		const casa = createNamed(db, 'areas', 'Casa');
		const trabalho = createNamed(db, 'areas', 'Trabalho');
		const p = createProject(db, { name: 'P', areaId: casa }, TODAY);
		const divergent = captureItem(db, { title: 'd', state: 'next', projectId: p, areaId: trabalho }, TODAY);
		// Semeada cru: item sem área própria (a captura hoje preencheria).
		const inheriting = Number(
			db
				.prepare(
					"INSERT INTO items (kind, title, state, project_id, position, created_at, updated_at) VALUES ('task', 'i', 'next', ?, 1, 0, 0)"
				)
				.run(p).lastInsertRowid
		);
		expect(divergentItemAreas(db).get(p)).toEqual([{ areaId: trabalho, count: 1 }]);
		alignProjectArea(db, p, casa, TODAY);
		expect(getProject(db, p, TODAY).areaId).toBe(casa);
		expect(getItem(db, divergent).areaId).toBe(casa);
		// Sem área própria segue herdando o projeto.
		expect(getItem(db, inheriting).areaId).toBeNull();
		expect(divergentItemAreas(db).get(p)).toBeUndefined();
		// Área inexistente é rejeitada; 'none' (null) limpa projeto e divergentes.
		expect(() => alignProjectArea(db, p, 999, TODAY)).toThrow(GtdError);
		alignProjectArea(db, p, null, TODAY);
		expect(getProject(db, p, TODAY).areaId).toBeNull();
		expect(getItem(db, divergent).areaId).toBeNull();
	});

	it('captura e edição preenchem a área própria do item em projeto com área', () => {
		const db = memDb();
		const area = createNamed(db, 'areas', 'Trabalho');
		const p = createProject(db, { name: 'P', areaId: area }, TODAY);
		// Captura direto no projeto: herda a área como própria.
		const a = captureItem(db, { title: 'a', state: 'next', projectId: p }, TODAY);
		expect(getItem(db, a).areaId).toBe(area);
		// Avulsa que entra no projeto depois: idem.
		const b = captureItem(db, { title: 'b', state: 'next' }, TODAY);
		updateItem(db, b, { projectId: p }, TODAY);
		expect(getItem(db, b).areaId).toBe(area);
		// Área explícita nunca é sobrescrita.
		const other = createNamed(db, 'areas', 'Casa');
		const c = captureItem(db, { title: 'c', state: 'next', areaId: other }, TODAY);
		updateItem(db, c, { projectId: p }, TODAY);
		expect(getItem(db, c).areaId).toBe(other);
	});

	it('projeto sequencial expõe só a primeira ação e destaca projetos sem próxima', () => {
		const db = memDb();
		const p = createProject(db, { name: 'S', executionMode: 'sequential' }, TODAY);
		const a = captureItem(db, { title: 'a', state: 'next', projectId: p }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next', projectId: p, starred: true }, TODAY);
		expect(listItems(db, 'next').map((i) => i.id)).toEqual([a]);
		expect(listItems(db, 'focus')).toHaveLength(0);
		completeItem(db, a);
		expect(listItems(db, 'next').map((i) => i.id)).toEqual([b]);
		updateProject(db, p, { executionMode: 'parallel' }, TODAY);
		expect(getProject(db, p).executionMode).toBe('parallel');
		completeItem(db, b);
		expect(getProject(db, p).stalled).toBe(true);
		expect(() => updateProject(db, p, { executionMode: 'x' }, TODAY)).toThrow(GtdError);
	});

	it('expõe a próxima ação e o progresso do projeto', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		expect(getProject(db, p)).toMatchObject({ nextAction: null, doneCount: 0, openCount: 0 });
		const a = captureItem(db, { title: 'primeira', state: 'next', projectId: p }, TODAY);
		captureItem(db, { title: 'segunda', state: 'next', projectId: p }, TODAY);
		captureItem(db, { title: 'depois', state: 'later', projectId: p }, TODAY);
		expect(getProject(db, p)).toMatchObject({ nextAction: 'primeira', doneCount: 0, openCount: 3 });
		completeItem(db, a);
		expect(getProject(db, p)).toMatchObject({ nextAction: 'segunda', doneCount: 1, openCount: 2 });
	});

	it('conclui e reabre projeto sem perder ações', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		const a = captureItem(db, { title: 'a', state: 'next', projectId: p }, TODAY);
		completeProject(db, p);
		expect(listProjects(db, ['completed'])).toHaveLength(1);
		reopenProject(db, p, TODAY);
		expect(listProjects(db)[0].openCount).toBe(1);
		expect(getItem(db, a).projectName).toBe('P');
	});

	it('concluir com as ações fecha-as junto; reabrir devolve exatamente elas', () => {
		const db = memDb();
		const pid = createProject(db, { name: 'P' }, TODAY);
		const a = captureItem(db, { title: 'a', projectId: pid, state: 'next' }, TODAY);
		const done = captureItem(db, { title: 'feita', projectId: pid, state: 'next' }, TODAY);
		completeItem(db, done);
		// Concluída antes de verdade: carimbo distinto do fechamento do projeto
		// (mesma limitação de granularidade do par lixeira/restaurar).
		db.prepare('UPDATE items SET completed_at = ? WHERE id = ?').run(Date.now() - 1000, done);
		const r = captureItem(
			db,
			{ title: 'repetir', projectId: pid, state: 'next', dueAt: TODAY, recurrence: 'daily:1' },
			TODAY
		);
		completeProject(db, pid, true);
		expect(getItem(db, a)).toMatchObject({ state: 'completed', previousState: 'next' });
		// Recorrência não gera a próxima ocorrência: o projeto está sendo encerrado.
		expect(getItem(db, r).state).toBe('completed');
		expect(listItems(db, 'next')).toHaveLength(0);
		reopenProject(db, pid, TODAY);
		expect(getItem(db, a).state).toBe('next');
		expect(getItem(db, r).state).toBe('next');
		// Concluída individualmente antes do projeto: permanece no Diário.
		expect(getItem(db, done).state).toBe('completed');
	});

	it('exclui permanentemente só da lixeira e esvazia a lixeira', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'a' }, TODAY);
		const b = captureItem(db, { title: 'b' }, TODAY);
		expect(() => deleteItemPermanently(db, a)).toThrow(GtdError);
		trashItem(db, a);
		deleteItemPermanently(db, a);
		trashItem(db, b);
		expect(emptyTrash(db)).toBe(1);
		expect(listItems(db, 'trash')).toHaveLength(0);
	});

	it('retenção do Diário remove só o que passou do prazo', () => {
		const db = memDb();
		const old = captureItem(db, { title: 'old' }, TODAY);
		const fresh = captureItem(db, { title: 'fresh' }, TODAY);
		completeItem(db, old);
		completeItem(db, fresh);
		db.prepare('UPDATE items SET completed_at = ? WHERE id = ?').run(Date.now() - 40 * DAY, old);
		expect(purgeLogbook(db, 0)).toBe(0);
		expect(purgeLogbook(db, 30)).toBe(1);
		expect(listItems(db, 'logbook').map((i) => i.id)).toEqual([fresh]);
	});

	it('retenção da lixeira remove o antigo e mantém o recente', () => {
		const db = memDb();
		const old = captureItem(db, { title: 'old' }, TODAY);
		const fresh = captureItem(db, { title: 'fresh' }, TODAY);
		trashItem(db, old);
		trashItem(db, fresh);
		// o antigo entrou há 40 dias; o recente, agora
		db.prepare('UPDATE items SET updated_at = ? WHERE id = ?').run(Date.now() - 40 * DAY, old);
		expect(purgeTrash(db, 0)).toBe(0);
		expect(purgeTrash(db, 30)).toBe(1);
		expect(listItems(db, 'trash').map((i) => i.id)).toEqual([fresh]);
		// projeto na lixeira há mais do prazo sai junto; a concluída fica no Diário
		const pid = createProject(db, { name: 'P' }, TODAY);
		const done = captureItem(db, { title: 'feita', projectId: pid, state: 'next' }, TODAY);
		completeItem(db, done);
		trashProject(db, pid);
		db.prepare('UPDATE projects SET completed_at = ? WHERE id = ?').run(Date.now() - 40 * DAY, pid);
		expect(purgeTrash(db, 30)).toBe(0);
		expect(() => getProject(db, pid)).toThrow(GtdError);
		expect(getItem(db, done)).toMatchObject({ state: 'completed', projectId: null });
	});

	it('aplica operações em lote atomicamente', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'a' }, TODAY);
		const b = captureItem(db, { title: 'b', tags: 'x' }, TODAY);
		bulkApply(db, [a, b], 'move', TODAY, 'next');
		bulkApply(db, [a, b], 'tag', TODAY, 'novo');
		expect(getItem(db, b)).toMatchObject({ state: 'next', tags: ['novo'] });
		expect(() => bulkApply(db, [a, b], 'move', TODAY, 'scheduled')).toThrow(GtdError);
		expect(() => bulkApply(db, [], 'complete', TODAY)).toThrow(GtdError);
		bulkApply(db, [a, b], 'complete', TODAY);
		expect(listItems(db, 'logbook')).toHaveLength(2);
	});
});

describe('validações de datas e limites', () => {
	it('rejeita início depois do prazo em captura e edição, exceto em Aguardando', () => {
		const db = memDb();
		expect(() =>
			captureItem(db, { title: 'x', state: 'next', startsAt: TODAY + 2 * DAY, dueAt: TODAY + DAY }, TODAY)
		).toThrow('a data de início não pode ser depois do prazo');
		// Em Aguardando a data de início é o follow-up ("acompanhar em"): pode
		// vir depois de um prazo.
		const w = captureItem(
			db,
			{ title: 'w', state: 'waiting', startsAt: TODAY + 2 * DAY, dueAt: TODAY + DAY },
			TODAY
		);
		expect(getItem(db, w)).toMatchObject({ state: 'waiting', startsAt: TODAY + 2 * DAY, dueAt: TODAY + DAY });
		// Editar um item aguardando (mantendo o estado) não valida as datas.
		updateItem(db, w, { title: 'w2' }, TODAY);
		expect(getItem(db, w).title).toBe('w2');
		// Saindo de Aguardando, a mesma combinação volta a ser rejeitada.
		expect(() => updateItem(db, w, { state: 'next' }, TODAY)).toThrow('a data de início');
		const id = captureItem(db, { title: 'a', state: 'next' }, TODAY);
		expect(() => updateItem(db, id, { startsAt: TODAY + DAY, dueAt: TODAY }, TODAY)).toThrow('a data de início');
		// Início igual ao prazo é aceito.
		updateItem(db, id, { startsAt: TODAY, dueAt: TODAY }, TODAY);
		expect(getItem(db, id)).toMatchObject({ startsAt: TODAY, dueAt: TODAY });
	});

	it('rejeita início depois do prazo em projetos (criação e edição)', () => {
		const db = memDb();
		expect(() =>
			createProject(db, { name: 'P', startsAt: TODAY + 2 * DAY, dueAt: TODAY + DAY }, TODAY)
		).toThrow('a data de início não pode ser depois do prazo');
		const p = createProject(db, { name: 'P', startsAt: TODAY, dueAt: TODAY + DAY }, TODAY);
		expect(() =>
			updateProject(db, p, { startsAt: TODAY + 2 * DAY, dueAt: TODAY + DAY }, TODAY)
		).toThrow('a data de início');
	});

	it('limita título (500) e notas (20 mil) dos itens', () => {
		const db = memDb();
		expect(() => captureItem(db, { title: 'x'.repeat(501) }, TODAY)).toThrow('título muito longo');
		// No limite exato passa.
		expect(getItem(db, captureItem(db, { title: 'x'.repeat(500) }, TODAY)).title).toHaveLength(500);
		const id = captureItem(db, { title: 'ok', notes: 'n'.repeat(20_000) }, TODAY);
		expect(getItem(db, id).notes).toHaveLength(20_000);
		expect(() => updateItem(db, id, { notes: 'n'.repeat(20_001) }, TODAY)).toThrow('notas longas demais');
		expect(() => updateItem(db, id, { title: 'x'.repeat(501) }, TODAY)).toThrow('título muito longo');
	});

	it('limita nomes de áreas, tags e pessoas a 200 caracteres', () => {
		const db = memDb();
		expect(() => createNamed(db, 'areas', 'a'.repeat(201))).toThrow('nome muito longo');
		expect(() => createNamed(db, 'tags', 't'.repeat(201))).toThrow('nome muito longo');
		const c = createNamed(db, 'contacts', 'c'.repeat(200));
		expect(() => renameNamed(db, 'contacts', c, 'c'.repeat(201))).toThrow('nome muito longo');
	});

	it('countList conta exatamente o que listItems carrega', () => {
		const db = memDb();
		const area = createNamed(db, 'areas', 'Casa');
		const p = createProject(db, { name: 'P', areaId: area }, TODAY);
		captureItem(db, { title: 'a', state: 'next', projectId: p, tags: 'x' }, TODAY);
		captureItem(db, { title: 'vencida', state: 'next', starred: true, dueAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'espera', state: 'waiting', startsAt: TODAY - DAY }, TODAY);
		captureItem(db, { title: 'depois', state: 'later', dueAt: TODAY + 5 * DAY }, TODAY);
		captureItem(db, { title: 'agendada', state: 'scheduled', startsAt: TODAY + DAY }, TODAY);
		captureItem(db, { title: 'entrada' }, TODAY);
		captureItem(db, { title: 'ref', kind: 'reference', state: 'next' }, TODAY);
		const base = { area: null, tagId: null } as const;
		for (const list of ['inbox', 'next', 'later', 'waiting', 'scheduled', 'someday', 'focus', 'logbook', 'trash'] as const) {
			expect(countList(db, list, base, TODAY)).toBe(listItems(db, list, base, TODAY).length);
		}
		// Com filtros: área herdada do projeto e prazo vencido.
		const areaFilter = { area, tagId: null } as const;
		expect(countList(db, 'next', areaFilter, TODAY)).toBe(listItems(db, 'next', areaFilter, TODAY).length);
		const overdue = { ...base, due: 'overdue' as const };
		expect(countList(db, 'next', overdue, TODAY)).toBe(listItems(db, 'next', overdue, TODAY).length);
		expect(countList(db, 'focus', overdue, TODAY)).toBe(listItems(db, 'focus', overdue, TODAY).length);
		// E os contadores do layout continuam coerentes com as listas (overdue =
		// itens do Foco com prazo vencido, a mesma conta que o filtro em JS fazia).
		const focusItems = listItems(db, 'focus', base, TODAY);
		const counts = countItems(db, base, TODAY);
		expect(counts.focus).toBe(focusItems.length);
		expect(counts.overdue).toBe(focusItems.filter((i) => i.dueAt != null && i.dueAt < TODAY).length);
	});
});

describe('projetos e organização', () => {
	it('transforma ação em projeto e mantém nomes únicos', () => {
		const db = memDb();
		const id = captureItem(db, { title: 'Reforma' }, TODAY);
		const pid = projectFromItem(db, id, TODAY);
		expect(listProjects(db)[0]).toMatchObject({ id: pid, name: 'Reforma' });
		expect(getItem(db, id).state).toBe('trash');
		createNamed(db, 'tags', 'Foo');
		expect(() => createNamed(db, 'tags', 'foo')).toThrow(GtdError);
	});

	it('valida datas e tags', () => {
		expect(() => parseDateInput('2025-02-30')).toThrow(GtdError);
		expect(parseDateInput('')).toBeNull();
		expect(parseTagNames('a, A ,#b')).toEqual(['a', 'b']);
	});

	it('rejeita vírgula no nome de área/tag/pessoa e reordena com posições duplicadas', () => {
		const db = memDb();
		// A vírgula quebraria o round-trip dos campos de tags.
		expect(() => createNamed(db, 'tags', 'a,b')).toThrow('vírgulas');
		const area = createNamed(db, 'areas', 'Casa');
		expect(() => renameNamed(db, 'areas', area, 'Casa, Quintal')).toThrow('vírgulas');

		const a = captureItem(db, { title: 'a', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next' }, TODAY);
		// Dados já inconsistentes: o fallback redistribui a partir da menor posição, sem pular para o topo.
		db.prepare('UPDATE items SET position = 5 WHERE id IN (?, ?)').run(a, b);
		reorderItems(db, [b, a]);
		expect(getItem(db, b).position).toBe(5);
		expect(getItem(db, a).position).toBe(6);
	});
});

describe('fase 5', () => {
	it('checklist com progresso e cópia carregando a regra de repetição', () => {
		const db = memDb();
		const id = captureItem(db, { title: 'Viagem', state: 'next', dueAt: TODAY, recurrence: 'weekly:1' }, TODAY);
		const a = addChecklistEntry(db, id, 'Passagens');
		addChecklistEntry(db, id, 'Hotel');
		toggleChecklistEntry(db, a, true);
		const cur = getItem(db, id);
		expect(cur.checklist.map((c) => c.done)).toEqual([true, false]);
		const copy = getItem(db, duplicateItem(db, id, TODAY));
		expect(copy.title).toBe('Viagem (cópia)');
		expect(copy.checklist.map((c) => c.done)).toEqual([true, false]);
		expect(copy.recurrence).toBe('weekly:1');
		expect(() => addChecklistEntry(db, id, '  ')).toThrow(GtdError);
	});

	it('captura, próxima ocorrência e cópia preservam categoria e modo de execução', () => {
		const db = memDb();
		const cat = createSomedayCategory(db, 'Um dia');
		const id = captureItem(
			db,
			{ title: 'Aprender Rust', state: 'someday', somedayCategoryId: cat, executionMode: 'sequential', dueAt: TODAY, recurrence: 'weekly:1' },
			TODAY
		);
		expect(getItem(db, id)).toMatchObject({ somedayCategoryId: cat, executionMode: 'sequential' });
		const next = getItem(db, completeItem(db, id, TODAY)!);
		expect(next).toMatchObject({ somedayCategoryId: cat, executionMode: 'sequential', recurrence: 'weekly:1' });
	});

	it('recorrência gera a próxima ocorrência uma única vez', () => {
		const db = memDb();
		const id = captureItem(db, { title: 'Pagar aluguel', state: 'next', dueAt: Date.UTC(2025, 0, 31), recurrence: 'monthly:1' }, TODAY);
		addChecklistEntry(db, id, 'Boleto');
		const next = completeItem(db, id, TODAY);
		expect(next).not.toBeNull();
		expect(completeItem(db, id, TODAY)).toBeNull();
		const n = getItem(db, next!);
		expect(n.dueAt).toBe(Date.UTC(2025, 1, 28));
		expect(n.recurrence).toBe('monthly:1');
		expect(n.checklist.every((c) => !c.done)).toBe(true);
		expect(getItem(db, id).recurrence).toBeNull();
		expect(listItems(db, 'next', undefined, TODAY).map((i) => i.id)).toEqual([next]);
	});

	it('valida recorrência e exige data', () => {
		const db = memDb();
		expect(() => parseRecurrence('hourly:1')).toThrow(GtdError);
		expect(() => parseRecurrence('daily:0')).toThrow(GtdError);
		expect(parseRecurrence('')).toBeNull();
		expect(advanceDate(Date.UTC(2024, 11, 15), { unit: 'yearly', every: 1 })).toBe(Date.UTC(2025, 11, 15));
		expect(() => captureItem(db, { title: 'x', recurrence: 'daily:1' }, TODAY)).toThrow(GtdError);
	});

	it('recorrência por dias da semana, após a conclusão e com fim', () => {
		const db = memDb();
		// 2025-06-09 é segunda; seg/qua/sex
		const mon = Date.UTC(2025, 5, 9);
		expect(advanceDate(mon, { unit: 'weekly', every: 1, weekdays: [1, 3, 5] })).toBe(Date.UTC(2025, 5, 11));
		expect(advanceDate(Date.UTC(2025, 5, 13), { unit: 'weekly', every: 2, weekdays: [1, 3, 5] })).toBe(Date.UTC(2025, 5, 23));
		expect(parseRecurrence('weekly:1;wd=1,3;after=1;until=2025-12-31;count=2')).toMatchObject({ weekdays: [1, 3], after: true, count: 2 });

		const a = captureItem(db, { title: 'após', state: 'next', dueAt: Date.UTC(2025, 0, 1), recurrence: 'daily:3;after=1' }, TODAY);
		expect(getItem(db, completeItem(db, a, TODAY)!).dueAt).toBe(TODAY + 3 * 86_400_000);

		const b = captureItem(db, { title: 'fim', state: 'next', dueAt: TODAY, recurrence: 'daily:1;count=1' }, TODAY);
		const b2 = completeItem(db, b, TODAY)!;
		expect(getItem(db, b2).recurrence).toBe('daily:1;count=0');
		expect(completeItem(db, b2, TODAY)).toBeNull();

		const c = captureItem(db, { title: 'até', state: 'next', dueAt: TODAY, recurrence: 'daily:1;until=2025-06-10' }, TODAY);
		expect(completeItem(db, c, TODAY)).toBeNull();
	});

	it('conclusão em lote respeita recorrência', () => {
		const db = memDb();
		const id = captureItem(db, { title: 'r', state: 'next', dueAt: TODAY, recurrence: 'daily:1' }, TODAY);
		bulkApply(db, [id], 'complete', TODAY);
		expect(listItems(db, 'next', undefined, TODAY)).toHaveLength(1);
	});

	it('referências: só na página Referências, com conversões e subitens', () => {
		const db = memDb();
		const ref = captureItem(db, { title: 'Senha do wifi', kind: 'reference', state: 'someday' }, TODAY);
		captureItem(db, { title: 'Comprar pão', state: 'next' }, TODAY);
		// O estado pedido é ignorado: referência guarda 'inbox' e não aparece em
		// nenhuma lista de ação, só na página Referências.
		expect(getItem(db, ref)).toMatchObject({ kind: 'reference', state: 'inbox' });
		expect(listReferences(db).map((i) => i.title)).toEqual(['Senha do wifi']);
		expect(listReferences(db, 'wifi')).toHaveLength(1);
		expect(listReferences(db, 'pão')).toHaveLength(0);
		expect(listReferences(db, 'wifi', { area: 'none', tagId: null })).toHaveLength(1);
		expect(listItems(db, 'someday')).toHaveLength(0);
		expect(listItems(db, 'inbox')).toHaveLength(0);
		// Subitens como passos (checklist).
		const step = addChecklistEntry(db, ref, 'Roteador');
		toggleChecklistEntry(db, step, true);
		expect(getItem(db, ref).checklist.map((c) => c.done)).toEqual([true]);
		// Conversão em ação: volta para a Entrada.
		setKind(db, ref, 'task');
		expect(getItem(db, ref)).toMatchObject({ kind: 'task', state: 'inbox' });
		expect(listItems(db, 'inbox')).toHaveLength(1);
		expect(listReferences(db)).toHaveLength(0);
	});

	it('referência antiga com estado de lista não vaza para as listas de ação', () => {
		const db = memDb();
		const now = Date.now();
		// Dados de antes da migração 19: referência guardada como someday.
		const id = Number(
			db
				.prepare(
					"INSERT INTO items (kind, title, state, position, created_at, updated_at) VALUES ('reference', 'r', 'someday', 0, ?, ?)"
				)
				.run(now, now).lastInsertRowid
		);
		expect(getItem(db, id).kind).toBe('reference');
		expect(listItems(db, 'someday')).toHaveLength(0);
		expect(listItems(db, 'focus')).toHaveLength(0);
		expect(listItems(db, 'logbook')).toHaveLength(0);
		expect(listReferences(db)).toHaveLength(1);
	});

	it('transforma referência em objetivo, preservando nome, notas e área', () => {
		const db = memDb();
		const area = createNamed(db, 'areas', 'Casa');
		const id = captureItem(db, { title: 'Aprender alemão', notes: 'material do curso', kind: 'reference', areaId: area }, TODAY);
		const gid = goalFromItem(db, id);
		expect(getGoal(db, gid)).toMatchObject({
			name: 'Aprender alemão',
			description: 'material do curso',
			areaId: area,
			status: 'active'
		});
		expect(getItem(db, id).state).toBe('trash');
		expect(listReferences(db)).toHaveLength(0);
	});

	it('preferências: padrões, validação e área sem atribuição', () => {
		const db = memDb();
		expect(loadPreferences(db).theme).toBe('dark');
		expect(loadPreferences(db).contentAlignment).toBe('center');
		expect(loadPreferences(db).completeSound).toBe('off');
		expect(loadPreferences(db).completeConfetti).toBe('off');
		savePreferences(db, { theme: 'dark', density: 'compact', contentAlignment: 'left' });
		expect(loadPreferences(db)).toMatchObject({ theme: 'dark', density: 'compact', contentAlignment: 'left' });
		savePreferences(db, { completeSound: 'chime', completeConfetti: 'on' });
		expect(loadPreferences(db)).toMatchObject({ completeSound: 'chime', completeConfetti: 'on' });
		expect(() => savePreferences(db, { completeSound: 'tada' })).toThrow(GtdError);
		expect(() => savePreferences(db, { theme: 'neon', accent: 'blue' })).toThrow(GtdError);
		expect(() => savePreferences(db, { contentAlignment: 'right' })).toThrow(GtdError);
		expect(loadPreferences(db).accent).toBe('green');
		const area = createNamed(db, 'areas', 'Casa');
		captureItem(db, { title: 'Sem área', state: 'next' }, TODAY);
		expect(listItems(db, 'next', { area, tagId: null }, TODAY)).toHaveLength(0);
		expect(listItems(db, 'next', { area, tagId: null, includeUnassigned: true }, TODAY)).toHaveLength(1);
	});
});

describe('cor da área', () => {
	it('salva, limpa e valida a cor', () => {
		const db = new DatabaseSync(':memory:');
		runMigrations(db);
		const id = createNamed(db, 'areas', 'Trabalho');
		expect(listNamed(db, 'areas')[0].color).toBeNull();
		setNamedColor(db, 'areas', id, '#FF8800');
		expect(listNamed(db, 'areas')[0].color).toBe('#ff8800');
		expect(() => setNamedColor(db, 'areas', id, 'vermelho')).toThrow(GtdError);
		setNamedColor(db, 'areas', id, '');
		expect(listNamed(db, 'areas')[0].color).toBeNull();
	});

	it('colore tags e contatos e separa a área do campo de tags', () => {
		const db = new DatabaseSync(':memory:');
		runMigrations(db);
		const tag = createNamed(db, 'tags', 'Casa');
		setNamedColor(db, 'tags', tag, '#3e63dd');
		expect(listNamed(db, 'tags')[0].color).toBe('#3e63dd');
		const contact = createNamed(db, 'contacts', 'Ana');
		setNamedColor(db, 'contacts', contact, '#e5484d');
		expect(listNamed(db, 'contacts')[0].color).toBe('#e5484d');
		const area = createNamed(db, 'areas', 'Trabalho');
		expect(resolveTagField(db, 'casa, trabalho, #pc')).toEqual({ areaId: area, contactId: null, tags: 'casa' });
		expect(resolveTagField(db, '@Ana, @Bia, !Trabalho, #a, #b')).toEqual({ areaId: area, contactId: contact, tags: 'a' });
		const r = resolveTagField(db, '!Novo, @Bia, #ctx, ctx');
		expect(r.tags).toBe('ctx');
		expect(listNamed(db, 'areas').map((a) => a.name)).toContain('Novo');
		expect(listNamed(db, 'contacts').map((c) => c.name)).toContain('Bia');
		expect(resolveTagField(db, '@Bia, !Trabalho', false)).toEqual({ areaId: area, contactId: null, tags: '' });
	});
});

describe('conversão de tipo de tag', () => {
	it('contexto vira pessoa e volta, levando os itens', () => {
		const db = new DatabaseSync(':memory:');
		runMigrations(db);
		const item = captureItem(db, { title: 'Ligar', tags: 'ana' }, TODAY);
		const contactId = convertNamed(db, 'tags', listNamed(db, 'tags')[0].id);
		expect(listNamed(db, 'tags')).toHaveLength(0);
		expect(getItem(db, item).contactId).toBe(contactId);
		convertNamed(db, 'contacts', contactId);
		expect(getItem(db, item).tags).toEqual(['ana']);
		expect(listNamed(db, 'contacts')).toHaveLength(0);
	});
});

describe('projeto na lixeira e edição em lote', () => {
	it('envia projeto à lixeira, restaura e edita em lote', () => {
		const db = memDb();
		const today = TODAY;
		const pid = createProject(db, { name: 'P' }, today);
		const a = captureItem(db, { title: 'a', projectId: pid, state: 'next' }, today);
		trashProject(db, pid);
		expect(getItem(db, a).state).toBe('trash');
		restoreProject(db, pid, today);
		expect(getItem(db, a).state).toBe('next');
		bulkApply(db, [a], 'energy', today, 'high');
		bulkApply(db, [a], 'minutes', today, '30');
		bulkApply(db, [a], 'due', today, '2030-01-02');
		const it = getItem(db, a);
		expect([it.energy, it.minutes, it.dueAt]).toEqual(['high', 30, Date.UTC(2030, 0, 2)]);
		trashProject(db, pid);
		emptyTrash(db);
		expect(db.prepare('SELECT COUNT(*) n FROM projects').get()!.n).toBe(0);
	});

	it('exclui projeto da lixeira mantendo as ações concluídas no Diário', () => {
		const db = memDb();
		const pid = createProject(db, { name: 'P' }, TODAY);
		const done = captureItem(db, { title: 'feita', projectId: pid, state: 'next' }, TODAY);
		completeItem(db, done);
		trashProject(db, pid);
		deleteProjectPermanently(db, pid);
		expect(() => getProject(db, pid)).toThrow(GtdError);
		const log = getItem(db, done);
		expect(log).toMatchObject({ state: 'completed', projectId: null, projectName: null });
		expect(listItems(db, 'logbook').map((i) => i.id)).toEqual([done]);
	});

	it('esvaziar a lixeira desvincula as ações concluídas dos projetos excluídos', () => {
		const db = memDb();
		const pid = createProject(db, { name: 'P' }, TODAY);
		const done = captureItem(db, { title: 'feita', projectId: pid, state: 'next' }, TODAY);
		completeItem(db, done);
		trashProject(db, pid);
		emptyTrash(db);
		expect(() => getProject(db, pid)).toThrow(GtdError);
		expect(getItem(db, done)).toMatchObject({ state: 'completed', projectId: null, projectName: null });
	});
});

describe('pendências adiadas', () => {
	it('busca FTS (trecho no meio da palavra) e consulta curta', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'Comprar leite integral' }, TODAY);
		updateItem(db, a, { notes: 'ver https://exemplo.com/x' }, TODAY);
		captureItem(db, { title: 'Outro' }, TODAY);
		expect(searchItems(db, 'leit').map((i) => i.id)).toEqual([a]);
		expect(searchItems(db, 'EXEMPLO').map((i) => i.id)).toEqual([a]);
		expect(searchItems(db, 'ou').length).toBe(1);
		updateItem(db, a, { title: 'Pagar conta' }, TODAY);
		expect(searchItems(db, 'leite')).toEqual([]);
		trashItem(db, a);
		deleteItemPermanently(db, a);
		expect(db.prepare("SELECT COUNT(*) n FROM items_fts WHERE items_fts MATCH 'conta'").get()!.n).toBe(0);
		expect(searchItems(db, 'conta')).toEqual([]);
	});

	it('filtra por intervalo de início', () => {
		const db = memDb();
		const day = 86_400_000;
		const a = captureItem(db, { title: 'a', state: 'next', startsAt: TODAY - day }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next', startsAt: TODAY - 3 * day }, TODAY);
		captureItem(db, { title: 'c', state: 'next' }, TODAY);
		const ids = (f: object) => listItems(db, 'next', { area: null, tagId: null, ...f }, TODAY).map((i) => i.id);
		expect(ids({ startFrom: TODAY - 2 * day })).toEqual([a]);
		expect(ids({ startTo: TODAY - 2 * day })).toEqual([b]);
	});

	it('filtra itens e projetos sem nenhuma tag', () => {
		const db = memDb();
		const tag = createNamed(db, 'tags', 'casa');
		const a = captureItem(db, { title: 'a', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'b', state: 'next', tags: 'casa' }, TODAY);
		const plain = createProject(db, { name: 'sem' }, TODAY);
		const tagged = createProject(db, { name: 'com', tags: 'casa' }, TODAY);
		expect(listItems(db, 'next', { area: null, tagId: 'none' }, TODAY).map((i) => i.id)).toEqual([a]);
		expect(listItems(db, 'next', { area: null, tagId: tag }, TODAY).map((i) => i.id)).toEqual([b]);
		expect(listProjects(db, ['active'], { area: null, tagId: 'none' }, TODAY).map((p) => p.id)).toEqual([plain]);
		expect(listProjects(db, ['active'], { area: null, tagId: tag }, TODAY).map((p) => p.id)).toEqual([tagged]);
	});

	it('retenção também apaga projetos concluídos antigos', () => {
		const db = memDb();
		const p = createProject(db, { name: 'velho' }, TODAY);
		completeProject(db, p);
		db.prepare('UPDATE projects SET completed_at = 1 WHERE id = ?').run(p);
		purgeLogbook(db, 30);
		expect(db.prepare('SELECT COUNT(*) n FROM projects').get()!.n).toBe(0);
	});
});
