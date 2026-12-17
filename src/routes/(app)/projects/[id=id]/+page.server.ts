import { error, redirect } from '@sveltejs/kit';
import { loadPreferences } from '#lib/gtd/preferences.ts';
import { listNamed } from '#lib/gtd/organize.ts';
import { getProject } from '#lib/gtd/projects.ts';
import { getCoverMeta } from '#lib/gtd/covers.ts';
import { projectItems } from '#lib/gtd/items.ts';
import { GtdError } from '#lib/gtd/core.ts';
import { AREA_COOKIE, appActions, areaFilterAllows } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, cookies }) => {
	try {
		const db = getDb();
		const project = getProject(db, Number(params.id));
		const areas = listNamed(db, 'areas');
		// O filtro global de área esconde o que não pertence a ela: na página do
		// projeto, volta para a listagem em vez de exibir "vazio".
		if (!areaFilterAllows(cookies.get(AREA_COOKIE), project.areaId, areas.map((a) => a.id))) {
			redirect(303, '/projects');
		}
		return {
			project,
			items: projectItems(db, project.id, loadPreferences(db).completedPosition === 'bottom'),
			areas,
			cover: getCoverMeta(db, 'project', project.id)
		};
	} catch (e) {
		if (e instanceof GtdError) error(e.status, e.message);
		throw e;
	}
};

export const actions: Actions = appActions;
