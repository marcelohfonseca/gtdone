import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db.ts';
import { hasAccount, setupAccount } from '#lib/auth/account.ts';
import { markOnboardingPending } from '#lib/gtd/sample-data.ts';
import { setSessionCookie } from '#lib/server/session-cookie.ts';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session) throw redirect(303, '/');
	// Conta única por banco: com conta criada, a página explica em vez de oferecer o form.
	return { hasAccount: hasAccount(getDb()) };
};

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		const email = String(data.get('email') ?? '');
		const password = String(data.get('password') ?? '');
		const db = getDb();
		const result = setupAccount(db, email, password);
		if (!result.ok) {
			return fail(400, { error: result.reason, email });
		}
		// Conta recém-criada: a oferta de itens de exemplo fica pendente para o
		// primeiro acesso (hooks redireciona para /welcome até a decisão).
		markOnboardingPending(db);
		setSessionCookie(cookies, url, result.token);
		throw redirect(303, '/');
	}
};
