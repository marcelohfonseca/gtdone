import { listReferences } from '#lib/gtd/items.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
	const { filter } = await parent();
	// A busca local (searchWithin do ItemList) cobre a filtragem no cliente.
	return { items: listReferences(getDb(), '', filter) };
};

export const actions: Actions = appActions;
