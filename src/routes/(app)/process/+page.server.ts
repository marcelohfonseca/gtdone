import { listItems } from '#lib/gtd/items.ts';
import { appActions } from '#lib/server/actions.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

// Modo de esclarecimento da Entrada, um item por vez (atalhos de teclado).
export const load: PageServerLoad = async ({ parent }) => {
	const { filter, today } = await parent();
	return { items: listItems(getDb(), 'inbox', filter, today) };
};

export const actions: Actions = appActions;
