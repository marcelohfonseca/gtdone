import { coverVersions } from '#lib/gtd/covers.ts';
import { listGoals } from '#lib/gtd/goals.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
	const db = getDb();
	const { filter } = await parent();
	const covers = coverVersions(db, 'goal');
	const byStatus = (status: 'active' | 'achieved' | 'archived') =>
		listGoals(db, [status], filter.area).map((g) => ({ ...g, cover: covers.get(g.id) ?? null }));
	return {
		active: byStatus('active'),
		achieved: byStatus('achieved'),
		archived: byStatus('archived')
	};
};

export const actions: Actions = appActions;
