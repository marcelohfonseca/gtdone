import { coverVersions } from '#lib/gtd/covers.ts';
import { listProjects } from '#lib/gtd/projects.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
	const { filter, today } = await parent();
	const db = getDb();
	const byState = (states: string[]) => listProjects(db, states, filter, today);
	const covers = coverVersions(db, 'project');
	const withCover = <T extends { id: number }>(list: T[]) => list.map((p) => ({ ...p, cover: covers.get(p.id) ?? null }));
	// Concluídos mais recentes primeiro: a seção mostra os primeiros e deixa o resto atrás de "Mostrar mais".
	const completed = byState(['completed']).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
	return {
		active: withCover(byState(['active'])),
		later: withCover(byState(['later'])),
		scheduled: withCover(byState(['scheduled'])),
		someday: withCover(byState(['someday'])),
		completed: withCover(completed)
	};
};

export const actions: Actions = appActions;
