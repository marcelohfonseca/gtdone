import { listCalendarItems, listItems } from '#lib/gtd/items.ts';
import { listProjects } from '#lib/gtd/projects.ts';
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
	return {
		step,
		total: STEPS.length,
		name,
		areaScope,
		items:
			name === 'projects' || name === 'calendar' || name === 'summary'
				? []
				: listItems(db, name, reviewFilter, today),
		reviewProjects: name === 'projects' ? listProjects(db, ['active'], reviewFilter, today) : [],
		calendarRecent:
			name === 'calendar' ? listCalendarItems(db, today - 7 * DAY, today, reviewFilter, today) : [],
		calendarUpcoming:
			name === 'calendar' ? listCalendarItems(db, today + DAY, today + 28 * DAY, reviewFilter, today) : []
	};
};

export const actions: Actions = appActions;
