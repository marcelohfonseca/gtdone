import { fail, redirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import type { DatabaseSync } from 'node:sqlite';
import { GtdError, parseDateInput, startOfTodayUtc } from '#lib/gtd/core.ts';
import {
	addChecklistEntry,
	bulkApply,
	duplicateItem,
	removeChecklistEntry,
	toggleChecklistEntry,
	captureItem,
	completeItem,
	deleteItemPermanently,
	emptyTrash,
	getItem,
	moveItem,
	reorderItems,
	restoreItem,
	setKind,
	setStarred,
	trashItem,
	tx,
	updateItem,
	type ItemInput,
	type ViewFilter
} from '#lib/gtd/items.ts';
import {
	createProject,
	projectFromItem,
	updateProject,
	alignProjectArea,
	completeProject,
	reopenProject,
	trashProject,
	restoreProject,
	deleteProjectPermanently
} from '#lib/gtd/projects.ts';
import { removeCover, setCover, type CoverKind } from '#lib/gtd/covers.ts';
import {
	createGoal,
	deleteGoal,
	goalFromItem,
	linkGoal,
	setGoalsFor,
	unlinkGoal,
	updateGoal,
	type LinkTarget
} from '#lib/gtd/goals.ts';
import {
	addColumn,
	createBoard,
	deleteBoard,
	effectiveColumn,
	getBoard,
	moveCard,
	moveColumnTo,
	reorderBoardColumn,
	removeColumn,
	renameColumn,
	setColumnLimit,
	setColumnSort,
	updateBoard
} from '#lib/gtd/kanban.ts';
import { loadPreferences, type Preferences } from '#lib/gtd/preferences.ts';
import { secureCookies } from '#lib/server/session-cookie.ts';
import { listNamed, resolveTagField, createSomedayCategory } from '#lib/gtd/organize.ts';
import { parseQuickAdd } from '#lib/nlp/quick-add.ts';
import { getDb } from './db.ts';

export const AREA_COOKIE = 'gtdone_area';

function positiveInt(v: string | null): number | null {
	const n = Number(v);
	return v && Number.isInteger(n) && n > 0 ? n : null;
}

function dateParam(v: string | null): number | null {
	try {
		return v ? parseDateInput(v) : null;
	} catch {
		return null;
	}
}

export function loadViewFilter(
	cookies: Cookies,
	url: URL,
	validAreaIds: number[],
	prefs?: Preferences
): ViewFilter {
	const raw = cookies.get(AREA_COOKIE);
	let area: ViewFilter['area'] = null;
	if (raw === 'none') area = 'none';
	else if (raw && validAreaIds.includes(Number(raw))) area = Number(raw);
	const q = url.searchParams;
	const energy = q.get('energy');
	const due = q.get('due');
	const createdFrom = dateParam(q.get('created_from'));
	const createdTo = dateParam(q.get('created_to'));
	return {
		area,
		tagId: q.get('tag') === 'none' ? 'none' : positiveInt(q.get('tag')),
		energy: energy === 'low' || energy === 'medium' || energy === 'high' ? energy : null,
		maxMinutes: positiveInt(q.get('time')),
		contactId: positiveInt(q.get('contact')),
		projectId: positiveInt(q.get('project')),
		due: due === 'overdue' || due === 'week' ? due : null,
		sort: q.get('sort') === 'due' ? 'due' : null,
		startFrom: dateParam(q.get('from')),
		startTo: dateParam(q.get('to')),
		// "Criado até" fecha o dia (23:59:59), para o intervalo incluir o dia escolhido.
		createdFrom,
		createdTo: createdTo == null ? null : createdTo + 86_400_000 - 1,
		includeUnassigned: prefs?.unassignedUnderFilter === 'visible',
		weekStart: prefs?.weekStart === 'sunday' ? 0 : 1
	};
}

// Páginas de detalhe (projeto/objetivo) só fazem sentido sob o filtro global de
// área quando o dono pertence à área filtrada; senão, o load redireciona para a
// listagem em vez de exibir a página "vazia". Mesma semântica do cookie em loadViewFilter.
export function areaFilterAllows(
	raw: string | undefined,
	ownerAreaId: number | null,
	validAreaIds: readonly number[]
): boolean {
	if (raw == null || raw === '') return true;
	if (raw === 'none') return ownerAreaId == null;
	return validAreaIds.includes(Number(raw)) ? ownerAreaId === Number(raw) : true;
}

function optId(fd: FormData, key: string): number | null {
	const v = String(fd.get(key) ?? '');
	if (!v) return null;
	if (!/^[1-9]\d*$/.test(v)) throw new GtdError('identificador inválido');
	return Number(v);
}

function reqId(fd: FormData, key = 'id'): number {
	const v = optId(fd, key);
	if (v == null) throw new GtdError('identificador inválido');
	return v;
}

function has(fd: FormData, key: string) {
	return fd.has(key);
}

function readItemInput(fd: FormData): ItemInput {
	const input: ItemInput = {};
	if (has(fd, 'title')) input.title = fd.get('title');
	if (has(fd, 'notes')) input.notes = fd.get('notes');
	if (has(fd, 'state')) input.state = fd.get('state');
	if (has(fd, 'dueAt')) input.dueAt = parseDateInput(fd.get('dueAt'));
	if (has(fd, 'startsAt')) input.startsAt = parseDateInput(fd.get('startsAt'));
	if (has(fd, 'energy')) input.energy = fd.get('energy');
	if (has(fd, 'minutes')) input.minutes = fd.get('minutes');
	if (has(fd, 'projectId')) input.projectId = optId(fd, 'projectId');
	if (has(fd, 'areaId')) input.areaId = optId(fd, 'areaId');
	if (has(fd, 'contactId')) input.contactId = optId(fd, 'contactId');
	if (has(fd, 'tags')) input.tags = fd.get('tags');
	if (has(fd, 'recurrence')) input.recurrence = fd.get('recurrence');
	if (has(fd, 'somedayCategoryId')) input.somedayCategoryId = optId(fd, 'somedayCategoryId');
	if (has(fd, 'executionMode')) input.executionMode = fd.get('executionMode');
	if (fd.get('starred') === '1') input.starred = true;
	if (fd.get('kind') === 'reference') input.kind = 'reference';
	return input;
}

// Quick Add: "$área", "@contexto", "!urgência" e datas escritas no título.
// Só preenche o que o formulário não definiu explicitamente.
function applyQuickAdd(db: DatabaseSync, input: ItemInput, today: number) {
	const areas = listNamed(db, 'areas');
	const r = parseQuickAdd(String(input.title ?? ''), {
		today,
		dateOrder: loadPreferences(db).dateFormat === 'mdy' ? 'mdy' : 'dmy',
		areas: areas.map((a) => a.name)
	});
	input.title = r.title;
	if (r.area && input.areaId === undefined) input.areaId = areas.find((a) => a.name === r.area)?.id;
	if (r.contexts.length && input.tags === undefined) input.tags = r.contexts.slice(0, 1);
	if (r.contacts.length && input.contactId === undefined) {
		const name = r.contacts[0];
		input.contactId = resolveTagField(db, `@${name}`).contactId;
	}
	if (r.urgency === 'high') input.starred = true;
	if (r.dueAt != null && input.dueAt === undefined) input.dueAt = r.dueAt;
	if (r.recurrence && input.recurrence === undefined) input.recurrence = `${r.recurrence.unit}:${r.recurrence.every}`;
}

type Handler = (db: DatabaseSync, fd: FormData, ev: RequestEvent, today: number) => unknown;

function act(handler: Handler) {
	return async (ev: RequestEvent) => {
		try {
			const fd = await ev.request.formData();
			handler(getDb(), fd, ev, startOfTodayUtc());
			return { ok: true };
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
	};
}

// Objetivos aceitam só área: nomes sem prefixo também são tratados como área.
function goalArea(db: DatabaseSync, csv: unknown): number | null {
	const forced = String(csv ?? '')
		.split(',')
		.map((x) => x.trim().replace(/^[!@#]+/, ''))
		.filter(Boolean)
		.map((x) => `!${x}`)
		.join(',');
	return resolveTagField(db, forced, false).areaId;
}

function areaOfFilter(ev: RequestEvent): number | null {
	const raw = ev.cookies.get(AREA_COOKIE);
	return raw && /^[1-9]\d*$/.test(raw) ? Number(raw) : null;
}

// A área do cookie só é aplicada se ainda existir (o cookie pode sobreviver à
// exclusão da área; aplicar o id morto violaria a FK).
function validAreaOfFilter(db: DatabaseSync, ev: RequestEvent): number | null {
	const area = areaOfFilter(ev);
	return area != null && db.prepare('SELECT 1 FROM areas WHERE id = ?').get(area) ? area : null;
}

// Preferência "Inbox e áreas": ao tirar uma tarefa da Entrada, ela herda a área filtrada.
function assignCurrentArea(db: DatabaseSync, ev: RequestEvent, id: number, fromInbox: boolean) {
	const area = validAreaOfFilter(db, ev);
	if (!fromInbox || area == null || loadPreferences(db).inboxArea !== 'assign') return;
	const cur = getItem(db, id);
	if (cur.areaId == null && cur.projectId == null) updateItem(db, id, { areaId: area }, startOfTodayUtc());
}

function readTarget(fd: FormData): LinkTarget {
	const kind = String(fd.get('kind') ?? '');
	if (kind === 'item') return { itemId: reqId(fd, 'targetId') };
	if (kind === 'project') return { projectId: reqId(fd, 'targetId') };
	throw new GtdError('tipo de vínculo inválido');
}

export const appActions = {
	capture: act((db, fd, ev, today) => {
		// Cadastros criados pelas tags (resolveTagField) e a captura em si
		// compartilham a transação: falha no item não deixa área/tag órfã.
		tx(db, () => {
			const input = readItemInput(fd);
			if (typeof input.tags === 'string') {
				const split = resolveTagField(db, input.tags);
				input.tags = split.tags;
				if (input.areaId === undefined && split.areaId !== null) input.areaId = split.areaId;
				if (input.contactId === undefined && split.contactId !== null) input.contactId = split.contactId;
			}
			if (fd.get('quick') === '1') applyQuickAdd(db, input, today);
			// A área filtrada só classifica a captura quando a preferência "Inbox e
			// áreas" pede; o padrão mantém a Entrada sem classificação.
			if (input.areaId === undefined && loadPreferences(db).inboxArea === 'assign') {
				input.areaId = validAreaOfFilter(db, ev);
			}
			captureItem(db, input, today);
		});
	}),
	edit: act((db, fd, _ev, today) => {
		const input = readItemInput(fd);
		// Cadastros criados pelas tags (resolveTagField) e a edição compartilham a
		// transação, como em capture: falha no update não deixa área/tag órfã.
		tx(db, () => {
			if (has(fd, 'tags')) {
				const split = resolveTagField(db, fd.get('tags'));
				input.areaId = split.areaId;
				input.contactId = split.contactId;
				input.tags = split.tags;
			}
			updateItem(db, reqId(fd), input, today);
		});
	}),
	move: act((db, fd, ev, today) => {
		// A mudança de lista e a área herdada ("Inbox e áreas") são atômicas.
		tx(db, () => {
			const starts = has(fd, 'startsAt') ? parseDateInput(fd.get('startsAt')) : undefined;
			const id = reqId(fd);
			const fromInbox = getItem(db, id).state === 'inbox';
			moveItem(db, id, String(fd.get('state') ?? ''), today, starts);
			assignCurrentArea(db, ev, id, fromInbox);
		});
	}),
	complete: act((db, fd, _ev, today) => completeItem(db, reqId(fd), today)),
	duplicate: act((db, fd, _ev, today) => duplicateItem(db, reqId(fd), today)),
	checkAdd: act((db, fd) => addChecklistEntry(db, reqId(fd), fd.get('title'))),
	checkToggle: act((db, fd) => toggleChecklistEntry(db, reqId(fd), fd.get('done') === '1')),
	checkRemove: act((db, fd) => removeChecklistEntry(db, reqId(fd))),
	trash: act((db, fd) => trashItem(db, reqId(fd))),
	restore: act((db, fd, _ev, today) => restoreItem(db, reqId(fd), today)),
	star: act((db, fd) => setStarred(db, reqId(fd), fd.get('starred') === '1')),
	kind: act((db, fd) => setKind(db, reqId(fd), String(fd.get('kind') ?? ''))),
	createSomedayCategory: act((db, fd) => {
		createSomedayCategory(db, fd.get('name'));
	}),
	reorder: act((db, fd) => {
		const ids = String(fd.get('ids') ?? '')
			.split(',')
			.map(Number);
		if (ids.some((n) => !Number.isInteger(n) || n < 1)) throw new GtdError('itens inválidos');
		reorderItems(db, ids);
	}),
	toProject: async (ev: RequestEvent) => {
		let id: number;
		try {
			const fd = await ev.request.formData();
			id = projectFromItem(getDb(), reqId(fd), startOfTodayUtc());
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/projects/${id}`);
	},
	// Conversão de referência (ou ação) em objetivo, como o toProject.
	toGoal: async (ev: RequestEvent) => {
		let id: number;
		try {
			const fd = await ev.request.formData();
			id = goalFromItem(getDb(), reqId(fd));
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/goals/${id}`);
	},
	alignProjectArea: act((db, fd, _ev, today) => {
		const v = String(fd.get('areaId') ?? '');
		alignProjectArea(db, reqId(fd), v === 'none' ? null : optId(fd, 'areaId'), today);
	}),
	createProject: async (ev: RequestEvent) => {
		let id: number;
		try {
			const fd = await ev.request.formData();
			id = createProject(
				getDb(),
				{
					name: fd.get('name'),
					desiredOutcome: fd.get('desiredOutcome'),
					areaId: optId(fd, 'areaId') ?? validAreaOfFilter(getDb(), ev)
				},
				startOfTodayUtc()
			);
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/projects/${id}`);
	},
	updateProject: act((db, fd, _ev, today) => {
		const id = reqId(fd);
		if (fd.get('complete') === '1') return completeProject(db, id, fd.get('items') === '1');
		if (fd.get('reopen') === '1') return reopenProject(db, id, today);
		if (fd.get('trash') === '1') return trashProject(db, id);
		if (fd.get('restore') === '1') return restoreProject(db, id, today);
		if (fd.get('purge') === '1') return deleteProjectPermanently(db, id);
		// resolveTagField cria áreas/contextos: mesma transação do update (como capture).
		tx(db, () => {
			const split = has(fd, 'tags') ? resolveTagField(db, fd.get('tags'), false) : null;
			updateProject(
				db,
				id,
				{
					name: fd.get('name'),
					desiredOutcome: fd.get('desiredOutcome'),
					notes: fd.get('notes'),
					state: fd.get('state'),
					areaId: split ? split.areaId : optId(fd, 'areaId'),
					startsAt: parseDateInput(fd.get('startsAt')),
					dueAt: parseDateInput(fd.get('dueAt')),
					tags: split ? split.tags : fd.get('tags'),
					executionMode: fd.get('executionMode'),
					somedayCategoryId: has(fd, 'somedayCategoryId') ? optId(fd, 'somedayCategoryId') : undefined
				},
				today
			);
		});
	}),
	moveProject: act((db, fd, _ev, today) => updateProject(db, reqId(fd), { state: fd.get('state') }, today)),
	coverUpload: async (ev: RequestEvent) => {
		try {
			const fd = await ev.request.formData();
			const kind: CoverKind = fd.get('kind') === 'goal' ? 'goal' : 'project';
			const file = fd.get('cover');
			if (!(file instanceof File) || file.size === 0) throw new GtdError('envie um arquivo de imagem');
			setCover(getDb(), kind, reqId(fd), file.type, Buffer.from(await file.arrayBuffer()));
			return { ok: true };
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
	},
	coverRemove: act((db, fd) => removeCover(db, fd.get('kind') === 'goal' ? 'goal' : 'project', reqId(fd))),
	createGoal: async (ev: RequestEvent) => {
		let id: number;
		try {
			const fd = await ev.request.formData();
			const db = getDb();
			// goalArea cria áreas: mesma transação da criação (como capture/edit).
			id = tx(db, () =>
				createGoal(db, {
					name: fd.get('name'),
					description: fd.get('description'),
					dueAt: parseDateInput(fd.get('dueAt')),
					areaId: fd.has('tags') ? goalArea(db, fd.get('tags')) : null
				})
			);
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/goals/${id}`);
	},
	updateGoal: act((db, fd) => {
		// A área lida das tags (goalArea cria áreas) e o update são atômicos.
		tx(db, () => {
			const input: Parameters<typeof updateGoal>[2] = {};
			if (has(fd, 'name')) input.name = fd.get('name');
			if (has(fd, 'description')) input.description = fd.get('description');
			if (has(fd, 'dueAt')) input.dueAt = parseDateInput(fd.get('dueAt'));
			if (has(fd, 'tags')) input.areaId = goalArea(db, fd.get('tags'));
			if (has(fd, 'status')) input.status = fd.get('status');
			updateGoal(db, reqId(fd), input);
		});
	}),
	deleteGoal: act((db, fd) => deleteGoal(db, reqId(fd))),
	goalLink: act((db, fd) => {
		const goalId = reqId(fd, 'goalId');
		if (fd.get('op') === 'unlink') unlinkGoal(db, goalId, readTarget(fd));
		else linkGoal(db, goalId, readTarget(fd));
	}),
	setGoals: act((db, fd) => {
		const ids = String(fd.get('goalIds') ?? '')
			.split(',')
			.filter(Boolean)
			.map(Number);
		if (ids.some((n) => !Number.isInteger(n) || n < 1)) throw new GtdError('identificador inválido');
		setGoalsFor(db, readTarget(fd), ids);
	}),
	createBoard: async (ev: RequestEvent) => {
		let id: number;
		try {
			const fd = await ev.request.formData();
			id = createBoard(getDb(), { name: fd.get('name'), groupBy: fd.get('groupBy') ?? 'state', projectId: optId(fd, 'projectId') });
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/kanban/${id}`);
	},
	updateBoard: act((db, fd) => {
		const input: Parameters<typeof updateBoard>[2] = {};
		if (has(fd, 'name')) input.name = fd.get('name');
		if (has(fd, 'groupBy')) input.groupBy = fd.get('groupBy');
		if (has(fd, 'projectId')) input.projectId = optId(fd, 'projectId');
		if (has(fd, 'columnWidth')) input.columnWidth = fd.get('columnWidth');
		updateBoard(db, reqId(fd), input);
	}),
	deleteBoard: act((db, fd) => deleteBoard(db, reqId(fd))),
	boardColumn: act((db, fd) => {
		const boardId = reqId(fd, 'boardId');
		const op = String(fd.get('op') ?? '');
		if (op === 'add') addColumn(db, boardId, fd.get('name'), fd.get('stateKey'));
		else if (op === 'rename') renameColumn(db, boardId, reqId(fd, 'columnId'), fd.get('name'));
		else if (op === 'remove') removeColumn(db, boardId, reqId(fd, 'columnId'));
		else if (op === 'move') {
			// Arraste da coluna para outra posição: o índice é a coluna de destino.
			const index = Number(fd.get('index'));
			if (!Number.isInteger(index) || index < 0) throw new GtdError('posição inválida');
			moveColumnTo(db, boardId, reqId(fd, 'columnId'), index);
		} else throw new GtdError('operação inválida');
	}),
	boardSort: act((db, fd) =>
		setColumnSort(db, reqId(fd, 'boardId'), String(fd.get('column') ?? ''), fd.get('sort'))
	),
	boardWip: act((db, fd) =>
		setColumnLimit(db, reqId(fd, 'boardId'), String(fd.get('column') ?? ''), fd.get('max'))
	),
	boardMove: act((db, fd, _ev, today) => {
		const boardId = reqId(fd, 'boardId');
		const column = String(fd.get('column') ?? '');
		const itemId = reqId(fd, 'itemId');
		// Movimentação e reordenação são atômicas: se a ordem for inválida, o
		// cartão não fica meio movido com um erro na tela.
		tx(db, () => {
			moveCard(db, boardId, itemId, column, today);
			// Ordem manual da coluna de destino (ids na nova sequência), quando enviado.
			const order = String(fd.get('order') ?? '')
				.split(',')
				.filter(Boolean)
				.map(Number);
			if (order.length >= 2) {
				// resolveState pode desviar o item (ex.: início futuro vira Agendadas):
				// ele sai da sequência e o restante da ordem segue valendo.
				const at = order.indexOf(itemId);
				if (at >= 0 && effectiveColumn(db, getBoard(db, boardId), getItem(db, itemId)) !== column) {
					order.splice(at, 1);
				}
				if (order.length >= 2) reorderBoardColumn(db, boardId, column, order);
			}
		});
	}),
	deleteForever: act((db, fd) => deleteItemPermanently(db, reqId(fd))),
	emptyTrash: act((db) => {
		emptyTrash(db);
	}),
	bulk: act((db, fd, _ev, today) => {
		const ids = String(fd.get('ids') ?? '')
			.split(',')
			.filter(Boolean)
			.map(Number);
		if (ids.some((n) => !Number.isInteger(n) || n < 1)) throw new GtdError('itens inválidos');
		bulkApply(db, ids, String(fd.get('op') ?? ''), today, String(fd.get('arg') ?? ''));
	}),
	setArea: async (ev: RequestEvent) => {
		const v = String((await ev.request.formData()).get('area') ?? '');
		if (v && v !== 'none' && !/^[1-9]\d*$/.test(v)) return fail(400, { error: 'área inválida' });
		ev.cookies.set(AREA_COOKIE, v, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: secureCookies(ev.url),
			maxAge: v ? 60 * 60 * 24 * 365 : 0
		});
		return { ok: true };
	}
};
