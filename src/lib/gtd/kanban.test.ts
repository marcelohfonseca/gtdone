import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import { captureItem, getItem } from './items.ts';
import { createProject } from './projects.ts';
import { NO_FILTER } from './items.ts';
import { addColumn, boardView, createBoard, deleteBoard, moveCard, removeColumn, renameColumn, shiftColumn, updateBoard } from './kanban.ts';

const TODAY = Date.UTC(2026, 0, 1);
const names = { none: 'Nenhum' };

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

describe('kanban', () => {
	it('groups by state and moves cards between states', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'Estados' });
		moveCard(db, b, a, 'waiting', TODAY);
		expect(getItem(db, a).state).toBe('waiting');
		moveCard(db, b, a, 'completed', TODAY);
		const cols = boardView(db, b, NO_FILTER, TODAY, names).columns;
		expect(cols.find((c) => c.key === 'completed')?.items).toHaveLength(1);
	});

	it('filters a board to one project', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		captureItem(db, { title: 'in', state: 'next', projectId: p }, TODAY);
		captureItem(db, { title: 'out', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'Só P', projectId: p });
		const next = boardView(db, b, NO_FILTER, TODAY, names).columns.find((c) => c.key === 'next');
		expect(next?.items.map((i) => i.title)).toEqual(['in']);
	});

	it('custom columns keep manual placement; unplaced cards go to the first column', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'C', groupBy: 'custom' });
		let view = boardView(db, b, NO_FILTER, TODAY, names);
		expect(view.columns.map((c) => c.name)).toEqual(['A fazer', 'Fazendo', 'Feito']);
		expect(view.columns[0].items).toHaveLength(1);
		moveCard(db, b, a, view.columns[2].key, TODAY);
		view = boardView(db, b, NO_FILTER, TODAY, names);
		expect(view.columns[2].items).toHaveLength(1);
		expect(getItem(db, a).state).toBe('next');
		addColumn(db, b, 'Extra');
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns).toHaveLength(4);
	});

	it('groups by project and reassigns on move; switching grouping rebuilds columns', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'Proj', groupBy: 'project' });
		moveCard(db, b, a, String(p), TODAY);
		expect(getItem(db, a).projectId).toBe(p);
		moveCard(db, b, a, 'none', TODAY);
		expect(getItem(db, a).projectId).toBeNull();
		updateBoard(db, b, { groupBy: 'state' });
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns.length).toBeGreaterThan(3);
		expect(() => addColumn(db, b, 'x', 'next')).toThrow();
	});

	it('referências não aparecem nos quadros nem podem ser movidas', () => {
		const db = memDb();
		const ref = captureItem(db, { title: 'Ref', kind: 'reference' }, TODAY);
		captureItem(db, { title: 'Ação', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'Estados' });
		// O quadro lista só ações; a referência não cai na coluna Entrada.
		const cols = boardView(db, b, NO_FILTER, TODAY, names).columns;
		expect(cols.find((c) => c.key === 'inbox')?.items).toHaveLength(0);
		expect(cols.find((c) => c.key === 'next')?.items.map((i) => i.title)).toEqual(['Ação']);
		// E o POST direto com o id da referência também não passa.
		expect(() => moveCard(db, b, ref, 'next', TODAY)).toThrow('referências não entram nos quadros');
	});

	it('rejeita coluna "Agendadas" e orienta o arraste de colunas legadas', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		expect(() => addColumn(db, b, 'Agendadas', 'scheduled')).toThrow('estado inválido');
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		expect(() => moveCard(db, b, a, 'scheduled', TODAY)).toThrow('para agendar');
	});

	it('renomeia, move e remove colunas; exclui quadro', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		let view = boardView(db, b, NO_FILTER, TODAY, names);
		const inbox = view.columns.find((c) => c.key === 'inbox')!;
		const later = view.columns.find((c) => c.key === 'later')!;

		renameColumn(db, b, inbox.id!, 'Caixa');
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns[0].name).toBe('Caixa');

		shiftColumn(db, b, inbox.id!, 1);
		view = boardView(db, b, NO_FILTER, TODAY, names);
		expect(view.columns[0]).toMatchObject({ key: 'next', name: 'Próximas' });
		expect(view.columns[1]).toMatchObject({ key: 'inbox', name: 'Caixa' });
		// as pontas não pass do fim: a primeira coluna não sobe além do início
		shiftColumn(db, b, view.columns[0].id!, -1);
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns[0]).toMatchObject({ key: 'next', name: 'Próximas' });
		// e a coluna deslocada volta para a posição original
		shiftColumn(db, b, view.columns[1].id!, -1);
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns[0]).toMatchObject({ key: 'inbox', name: 'Caixa' });

		const count = boardView(db, b, NO_FILTER, TODAY, names).columns.length;
		removeColumn(db, b, later.id!);
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns).toHaveLength(count - 1);

		deleteBoard(db, b);
		expect(() => boardView(db, b, NO_FILTER, TODAY, names)).toThrow('quadro não encontrado');
	});
});
