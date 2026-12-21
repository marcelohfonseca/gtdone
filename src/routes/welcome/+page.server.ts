import { fail, redirect } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import { getDb } from '#lib/server/db.ts';
import { isOnboardingPending, markOnboardingDone, seedSampleData } from '#lib/gtd/sample-data.ts';
import type { Actions, PageServerLoad } from './$types';

// A sessão e o redirecionamento de contas sem decisão pendente ficam no hooks;
// aqui só a decisão em si. Sem sessão o hooks já manda para /login ou /setup.
export const load: PageServerLoad = () => {
	if (!isOnboardingPending(getDb())) throw redirect(303, '/');
};

export const actions: Actions = {
	sample: () => {
		const db = getDb();
		if (!isOnboardingPending(db)) throw redirect(303, '/');
		try {
			seedSampleData(db);
		} catch (e) {
			if (e instanceof GtdError) return fail(400, { error: e.message });
			throw e;
		}
		markOnboardingDone(db);
		throw redirect(303, '/inbox');
	},
	skip: () => {
		const db = getDb();
		if (!isOnboardingPending(db)) throw redirect(303, '/');
		markOnboardingDone(db);
		throw redirect(303, '/inbox');
	}
};
