import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import { captureItem, getItem } from './items.ts';
import { createProject } from './projects.ts';
import { NO_FILTER } from './items.ts';
import { addColumn, boardView, createBoard, deleteBoard, getBoard, moveCard, moveColumnTo, removeColumn, renameColumn, reorderBoardColumn, setColumnLimit, setColumnSort, updateBoard } from './kanban.ts';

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

	it('reposiciona colunas livremente (arraste no quadro)', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		const ids = () => boardView(db, b, NO_FILTER, TODAY, names).columns.map((c) => c.id);
		const [inbox, next] = ids();
		// Primeira coluna vai para o fim: assume o índice de destino.
		moveColumnTo(db, b, inbox!, ids().length - 1);
		expect(ids()[ids().length - 1]).toBe(inbox);
		expect(ids()[0]).toBe(next);
		// E volta para o início.
		moveColumnTo(db, b, inbox!, 0);
		expect(ids()[0]).toBe(inbox);
		// Índice fora dos limites é clampado; coluna de outro quadro é rejeitada.
		moveColumnTo(db, b, next!, 99);
		expect(ids()[ids().length - 1]).toBe(next);
		const other = createBoard(db, { name: 'Outro' });
		expect(() => moveColumnTo(db, other, inbox!, 0)).toThrow('coluna não encontrada');
	});

	it('ordena os itens da coluna pelo critério escolhido, por coluna', () => {
		const db = memDb();
		const day = (n: number) => Date.UTC(2026, 0, n);
		const a = captureItem(db, { title: 'Zebra', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'Abacaxi', state: 'next' }, TODAY);
		const c = captureItem(db, { title: 'Manga', state: 'next' }, TODAY);
		// Datas/criação via UPDATE: início futuro na captura resolveria para "scheduled".
		const upd = db.prepare('UPDATE items SET created_at = ?, due_at = ?, starts_at = ? WHERE id = ?');
		upd.run(day(1), day(20), day(10), a);
		upd.run(day(2), day(5), null, b);
		upd.run(day(3), null, day(2), c);
		const board = createBoard(db, { name: 'Estados' });
		const titles = (key: string) =>
			boardView(db, board, NO_FILTER, TODAY, names).columns.find((x) => x.key === key)!.items.map((i) => i.title);

		// Padrão: manual (ordem de captura/posição).
		expect(titles('next')).toEqual(['Zebra', 'Abacaxi', 'Manga']);

		setColumnSort(db, board, 'next', 'title');
		expect(titles('next')).toEqual(['Abacaxi', 'Manga', 'Zebra']);

		setColumnSort(db, board, 'next', 'created-asc');
		expect(titles('next')).toEqual(['Zebra', 'Abacaxi', 'Manga']);
		setColumnSort(db, board, 'next', 'created-desc');
		expect(titles('next')).toEqual(['Manga', 'Abacaxi', 'Zebra']);

		// Vencimento/início: mais próximo primeiro, sem data no fim — só na coluna "next".
		setColumnSort(db, board, 'next', 'due');
		expect(titles('next')).toEqual(['Abacaxi', 'Zebra', 'Manga']);
		setColumnSort(db, board, 'next', 'start');
		expect(titles('next')).toEqual(['Manga', 'Zebra', 'Abacaxi']);
		// As outras colunas seguem manuais.
		expect(titles('inbox')).toEqual([]);

		// Critério persiste entre views e sobrescreve.
		setColumnSort(db, board, 'next', 'manual');
		expect(titles('next')).toEqual(['Zebra', 'Abacaxi', 'Manga']);

		// Validação: critério e coluna desconhecidos não passam.
		expect(() => setColumnSort(db, board, 'next', 'bogus')).toThrow('ordenação inválida');
		expect(() => setColumnSort(db, board, 'nope', 'title')).toThrow('coluna inválida');
	});

	it('guarda ordenação também nos agrupamentos automáticos (projeto/área)', () => {
		const db = memDb();
		const p = createProject(db, { name: 'P' }, TODAY);
		captureItem(db, { title: 'B', state: 'next', projectId: p }, TODAY);
		captureItem(db, { title: 'A', state: 'next', projectId: p }, TODAY);
		const b = createBoard(db, { name: 'Proj', groupBy: 'project' });
		const col = () => boardView(db, b, NO_FILTER, TODAY, names).columns.find((c) => c.key === String(p))!;
		expect(col().items.map((i) => i.title)).toEqual(['B', 'A']);
		setColumnSort(db, b, String(p), 'title');
		expect(col().items.map((i) => i.title)).toEqual(['A', 'B']);
		// A coluna "none" também tem critério próprio; id inexistente é rejeitado.
		setColumnSort(db, b, 'none', 'title');
		expect(() => setColumnSort(db, b, '999', 'title')).toThrow('coluna inválida');
	});

	it('critérios de Foco sobem os itens selecionados para o topo da coluna', () => {
		const db = memDb();
		const day = (n: number) => Date.UTC(2026, 0, n);
		// Próximas (ordem de captura): comum, vence hoje, vencida, estrela.
		captureItem(db, { title: 'Comum', state: 'next' }, TODAY);
		const dueToday = captureItem(db, { title: 'Hoje', state: 'next' }, TODAY);
		const over = captureItem(db, { title: 'Vencida', state: 'next' }, TODAY);
		captureItem(db, { title: 'Estrela', state: 'next', starred: true }, TODAY);
		// Aguardando: acompanhamento futuro e devido.
		const waitLater = captureItem(db, { title: 'Aguarda depois', state: 'waiting' }, TODAY);
		const waitNow = captureItem(db, { title: 'Acompanhar', state: 'waiting' }, TODAY);
		// Datas pela porta de trás (início futuro na captura resolveria para agendada).
		const upd = db.prepare('UPDATE items SET due_at = ?, starts_at = ? WHERE id = ?');
		upd.run(day(1), null, dueToday); // próxima com prazo hoje
		upd.run(day(0), null, over); // vencida ontem
		upd.run(null, day(5), waitLater); // acompanhar depois
		upd.run(null, day(1), waitNow); // acompanhar hoje
		const board = createBoard(db, { name: 'Estados' });
		const titles = (key: string) =>
			boardView(db, board, NO_FILTER, TODAY, names).columns.find((c) => c.key === key)!.items.map((i) => i.title);

		// Manual: ordem de captura em cada coluna.
		expect(titles('next')).toEqual(['Comum', 'Hoje', 'Vencida', 'Estrela']);
		expect(titles('waiting')).toEqual(['Aguarda depois', 'Acompanhar']);

		// Foco (página Foco): em Próximas sobem vence-hoje, vencida e estrela;
		// em Aguardando, o acompanhamento devido.
		setColumnSort(db, board, 'next', 'focus');
		setColumnSort(db, board, 'waiting', 'focus');
		expect(titles('next')).toEqual(['Hoje', 'Vencida', 'Estrela', 'Comum']);
		expect(titles('waiting')).toEqual(['Acompanhar', 'Aguarda depois']);

		// Foco (estrela apenas): só a estrela sobe; sem estrelas, Aguardando volta à ordem de posição.
		setColumnSort(db, board, 'next', 'focus-star');
		setColumnSort(db, board, 'waiting', 'focus-star');
		expect(titles('next')).toEqual(['Estrela', 'Comum', 'Hoje', 'Vencida']);
		expect(titles('waiting')).toEqual(['Aguarda depois', 'Acompanhar']);

		// Foco (estrela e vencidos/vence hoje): o acompanhamento não sobe.
		setColumnSort(db, board, 'next', 'focus-urgent');
		setColumnSort(db, board, 'waiting', 'focus-urgent');
		expect(titles('next')).toEqual(['Hoje', 'Vencida', 'Estrela', 'Comum']);
		expect(titles('waiting')).toEqual(['Aguarda depois', 'Acompanhar']);
	});

	it('rejeita coluna "Agendadas" e orienta o arraste de colunas legadas', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		expect(() => addColumn(db, b, 'Agendadas', 'scheduled')).toThrow('estado inválido');
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		expect(() => moveCard(db, b, a, 'scheduled', TODAY)).toThrow('para agendar');
	});

	it('renomeia e remove colunas; exclui quadro', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		const view = boardView(db, b, NO_FILTER, TODAY, names);
		const inbox = view.columns.find((c) => c.key === 'inbox')!;
		const later = view.columns.find((c) => c.key === 'later')!;

		renameColumn(db, b, inbox.id!, 'Caixa');
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns[0].name).toBe('Caixa');

		const count = boardView(db, b, NO_FILTER, TODAY, names).columns.length;
		removeColumn(db, b, later.id!);
		expect(boardView(db, b, NO_FILTER, TODAY, names).columns).toHaveLength(count - 1);

		deleteBoard(db, b);
		expect(() => boardView(db, b, NO_FILTER, TODAY, names)).toThrow('quadro não encontrado');
	});

	it('define limite de WIP por coluna; a ordenação da mesma coluna segue intacta', () => {
		const db = memDb();
		captureItem(db, { title: 'A', state: 'next' }, TODAY);
		captureItem(db, { title: 'B', state: 'next' }, TODAY);
		const b = createBoard(db, { name: 'Estados' });
		const next = () => boardView(db, b, NO_FILTER, TODAY, names).columns.find((c) => c.key === 'next')!;
		expect(next().maxItems).toBeNull();
		setColumnLimit(db, b, 'next', 2);
		expect(next().maxItems).toBe(2);
		// Vazio ou 0 remove o limite; valor e coluna desconhecidos não passam.
		setColumnLimit(db, b, 'next', '');
		expect(next().maxItems).toBeNull();
		setColumnLimit(db, b, 'next', 0);
		expect(next().maxItems).toBeNull();
		expect(() => setColumnLimit(db, b, 'next', 'x')).toThrow('limite inválido');
		expect(() => setColumnLimit(db, b, 'next', 1000)).toThrow('limite inválido');
		expect(() => setColumnLimit(db, b, 'nope', 3)).toThrow('coluna inválida');
		// O limite não pisca na ordenação escolhida para a mesma coluna.
		setColumnSort(db, b, 'next', 'title');
		setColumnLimit(db, b, 'next', 5);
		expect(next()).toMatchObject({ sort: 'title', maxItems: 5 });
	});

	it('reordena coluna personalizada com cartões ainda não distribuídos', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'B', state: 'next' }, TODAY);
		const board = createBoard(db, { name: 'C', groupBy: 'custom' });
		// Sem atribuição, ambos caem na primeira coluna — e reordenar deve valer
		// (a validação segue a mesma regra de coluna efetiva do boardView).
		const first = boardView(db, board, NO_FILTER, TODAY, names).columns[0];
		expect(first.items.map((i) => i.title)).toEqual(['A', 'B']);
		reorderBoardColumn(db, board, String(first.id), [b, a]);
		expect(boardView(db, board, NO_FILTER, TODAY, names).columns[0].items.map((i) => i.title)).toEqual(['B', 'A']);
	});

	it('reordena manualmente os cartões da coluna (arraste sobre outro cartão)', () => {
		const db = memDb();
		const a = captureItem(db, { title: 'A', state: 'next' }, TODAY);
		const b = captureItem(db, { title: 'B', state: 'next' }, TODAY);
		const c = captureItem(db, { title: 'C', state: 'later' }, TODAY);
		const board = createBoard(db, { name: 'Estados' });
		const titles = () =>
			boardView(db, board, NO_FILTER, TODAY, names).columns.find((x) => x.key === 'next')!.items.map((i) => i.title);
		expect(titles()).toEqual(['A', 'B']);
		// Sequência nova enviada pelo quadro: B antes de A.
		reorderBoardColumn(db, board, 'next', [b, a]);
		expect(titles()).toEqual(['B', 'A']);
		// Item de outra coluna na sequência é rejeitado, assim como duplicado.
		expect(() => reorderBoardColumn(db, board, 'next', [a, c])).toThrow('itens inválidos');
		expect(() => reorderBoardColumn(db, board, 'next', [a, a])).toThrow('itens inválidos');
		// Coluna inexistente também não passa.
		expect(() => reorderBoardColumn(db, board, 'nope', [a, b])).toThrow('coluna inválida');
	});

	it('largura das colunas do quadro é validada e persiste', () => {
		const db = memDb();
		const b = createBoard(db, { name: 'Estados' });
		expect(getBoard(db, b).columnWidth).toBeNull();
		updateBoard(db, b, { columnWidth: '20' });
		expect(getBoard(db, b).columnWidth).toBe(20);
		updateBoard(db, b, { columnWidth: '' });
		expect(getBoard(db, b).columnWidth).toBeNull();
		expect(() => updateBoard(db, b, { columnWidth: '17' })).toThrow('largura inválida');
	});

	it('a migração 21 leva a ordenação da tabela antiga para board_column_prefs', () => {
		const db = new DatabaseSync(':memory:');
		db.exec('PRAGMA foreign_keys = ON;');
		runMigrations(db, 20);
		const b = createBoard(db, { name: 'Estados' });
		db.prepare('INSERT INTO board_column_sorts (board_id, column_key, sort) VALUES (?, ?, ?)').run(b, 'next', 'title');
		runMigrations(db);
		// A tabela antiga sumiu; a preferência segue válida e sem limite de WIP.
		expect(() => db.prepare('SELECT 1 FROM board_column_sorts').get()).toThrow();
		const next = boardView(db, b, NO_FILTER, TODAY, names).columns.find((c) => c.key === 'next')!;
		expect(next).toMatchObject({ sort: 'title', maxItems: null });
	});
});
