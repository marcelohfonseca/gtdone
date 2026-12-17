import { listCalendarItems, listItems } from '#lib/gtd/items.ts';
import { listProjects, divergentItemAreas } from '#lib/gtd/projects.ts';
import { horizonGoals } from '#lib/gtd/goals.ts';
import { listTagStats } from '#lib/gtd/tags.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

const DAY = 86_400_000;
const STEPS = ['inbox', 'calendar', 'projects', 'next', 'waiting', 'scheduled', 'someday', 'summary'] as const;

export const load: PageServerLoad = async ({ url, parent }) => {
	const { filter, today } = await parent();
	const db = getDb();
	const areaScope = url.searchParams.get('scope') === 'all' ? 'all' : 'current';
	const reviewFilter = areaScope === 'all' ? { ...filter, area: null } : filter;
	const asked = Number(url.searchParams.get('step'));
	const step = Number.isInteger(asked) && asked >= 0 && asked < STEPS.length ? asked : 0;
	const name = STEPS[step];
	// Ações abertas com área diferente da área do projeto: inconsistência a resolver na revisão.
	const divergences = name === 'projects' ? divergentItemAreas(db) : new Map<number, { areaId: number; count: number }[]>();
	// Horizontes (fase de projetos): objetivos estagnados/com prazo próximo e áreas silenciosas.
	const horizons =
		name === 'projects'
			? {
					goals: horizonGoals(db, today, reviewFilter.area ?? null),
					// Área silenciosa: sem ações abertas e sem projetos vivos.
					areas: listTagStats(db, 'areas', today)
						.filter(
							(a) =>
								a.openCount === 0 &&
								a.projectCount === 0 &&
								(areaScope === 'all' || reviewFilter.area === null || reviewFilter.area === a.id)
						)
						.map((a) => ({ id: a.id, name: a.name }))
				}
			: { goals: [], areas: [] as { id: number; name: string }[] };
	return {
		step,
		total: STEPS.length,
		name,
		areaScope,
		horizons,
		items:
			name === 'projects' || name === 'calendar' || name === 'summary'
				? []
				: listItems(db, name, reviewFilter, today),
		reviewProjects:
			name === 'projects'
				? listProjects(db, ['active'], reviewFilter, today).map((p) => ({
						...p,
						divergentAreas: divergences.get(p.id) ?? []
					}))
				: [],
		calendarRecent:
			name === 'calendar' ? listCalendarItems(db, today - 7 * DAY, today, reviewFilter, today) : [],
		calendarUpcoming:
			name === 'calendar' ? listCalendarItems(db, today + DAY, today + 28 * DAY, reviewFilter, today) : []
	};
};

export const actions: Actions = appActions;
