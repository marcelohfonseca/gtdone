import { coverVersions } from '#lib/gtd/covers.ts';
import { listItems } from '#lib/gtd/items.ts';
import { LIST_META, type ListName, type StateList } from '#lib/gtd/core.ts';
import { parseFocusView, parseItemGrouping } from '#lib/gtd/list-view.ts';
import { listProjects } from '#lib/gtd/projects.ts';
import { getSetting } from '#lib/gtd/organize.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent, url }) => {
	const { filter, today } = await parent();
	const list = params.list as ListName;
	const db = getDb();
	const projectStates: Record<string, string[]> = {
		next: ['active'],
		later: ['later'],
		scheduled: ['scheduled'],
		someday: ['someday'],
		logbook: ['completed'],
		trash: ['trash']
	};
	const covers = coverVersions(db, 'project');
	const focusView = parseFocusView(url.searchParams.get('view'));
	const allItems = listItems(db, list, filter, today);
	const items =
		list !== 'focus' || focusView === 'both'
			? allItems
			: focusView === 'starred'
				? allItems.filter((item) => item.starred)
				: focusView === 'waiting'
					? allItems.filter((item) => item.state === 'waiting')
					: allItems.filter((item) => item.kind === 'task' && item.dueAt != null && item.dueAt < today);
	// No Diário e na Lixeira os projetos entram nos grupos de data: mais recentes primeiro.
	const withCovers = projectStates[list]
		? listProjects(db, projectStates[list], filter, today).map((p) => ({ ...p, cover: covers.get(p.id) ?? null }))
		: [];
	if (list === 'logbook' || list === 'trash') withCovers.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
	return {
		list,
		groupBy: parseItemGrouping(url.searchParams.get('group')),
		focusView,
		meta: LIST_META[list],
		items,
		groupedProjects: withCovers,
		// Retenção da lixeira (0 = guardar tudo), para o aviso e os dias restantes.
		trashRetentionDays: list === 'trash' ? Number(getSetting(db, 'trash.retentionDays') ?? 30) : 0,
		defaultState: (['inbox', 'next', 'later', 'waiting', 'scheduled', 'someday'].includes(list)
			? list
			: list === 'focus'
				? 'next'
				: null) as StateList | null
	};
};

export const actions: Actions = appActions;
