import { error } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import { coverVersions } from '#lib/gtd/covers.ts';
import { listGoals } from '#lib/gtd/goals.ts';
import type { NamedKind } from '#lib/gtd/organize.ts';
import { getTagStats, listTagItems, listTagProjects } from '#lib/gtd/tags.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const { today } = await parent();
	try {
		const db = getDb();
		const kind = params.kind as NamedKind;
		const id = Number(params.id);
		const stats = getTagStats(db, kind, id, today);
		const covers = coverVersions(db, 'project');
		const goalCovers = coverVersions(db, 'goal');
		return {
			kind,
			stats,
			items: listTagItems(db, kind, id, today),
			tagProjects: listTagProjects(db, kind, id, today).map((p) => ({ ...p, cover: covers.get(p.id) ?? null })),
			tagGoals: (kind === 'areas' ? listGoals(db, ['active'], id) : []).map((g) => ({ ...g, cover: goalCovers.get(g.id) ?? null }))
		};
	} catch (e) {
		if (e instanceof GtdError) error(e.status, e.message);
		throw e;
	}
};

export const actions: Actions = appActions;
