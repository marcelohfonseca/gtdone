import { listTagStats } from '#lib/gtd/tags.ts';
import { getDb } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
	const { today } = await parent();
	const db = getDb();
	return {
		areas: listTagStats(db, 'areas', today),
		contacts: listTagStats(db, 'contacts', today),
		tags: listTagStats(db, 'tags', today)
	};
};
