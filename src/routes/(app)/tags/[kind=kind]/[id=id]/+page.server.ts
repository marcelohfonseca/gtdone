import { error, redirect } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import { coverVersions } from '#lib/gtd/covers.ts';
import { listGoals } from '#lib/gtd/goals.ts';
import type { NamedKind } from '#lib/gtd/organize.ts';
import { getTagStats, listTagItems, listTagProjects } from '#lib/gtd/tags.ts';
import { AREA_COOKIE, areaFilterAllows, appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent, cookies }) => {
	const { today, filter, areas } = await parent();
	try {
		const db = getDb();
		const kind = params.kind as NamedKind;
		const id = Number(params.id);
		// Página de uma área fora do filtro global: volta para a listagem,
		// como fazem as páginas de projeto/objetivo (areaFilterAllows).
		if (kind === 'areas' && !areaFilterAllows(cookies.get(AREA_COOKIE), id, areas.map((a) => a.id))) {
			redirect(303, '/tags');
		}
		const stats = getTagStats(db, kind, id, today);
		const covers = coverVersions(db, 'project');
		const goalCovers = coverVersions(db, 'goal');
		return {
			kind,
			stats,
			// Contexto/pessoa seguem o filtro global de área como as outras listas.
			items: listTagItems(db, kind, id, today, filter),
			tagProjects: listTagProjects(db, kind, id, today, filter).map((p) => ({ ...p, cover: covers.get(p.id) ?? null })),
			tagGoals: (kind === 'areas' ? listGoals(db, ['active'], id) : []).map((g) => ({ ...g, cover: goalCovers.get(g.id) ?? null }))
		};
	} catch (e) {
		if (e instanceof GtdError) error(e.status, e.message);
		throw e;
	}
};

export const actions: Actions = appActions;
