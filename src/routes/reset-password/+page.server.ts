import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db.ts';
import { consumePasswordReset, verifyPasswordReset } from '#lib/auth/reset.ts';
import { recordFailure, recordSuccess, retryAfterMs } from '#lib/auth/rate-limit.ts';
import { log } from '#lib/server/log.ts';

export const load: PageServerLoad = ({ url }) => {
	const token = url.searchParams.get('token') ?? '';
	if (!token) throw redirect(303, '/forgot-password');
	return { token, invalido: !verifyPasswordReset(getDb(), token) };
};

export const actions: Actions = {
	default: async ({ request, getClientAddress }) => {
		const data = await request.formData();
		const token = String(data.get('token') ?? '');
		const password = String(data.get('password') ?? '');
		const confirm = String(data.get('confirm') ?? '');
		const ip = getClientAddress();
		const wait = retryAfterMs(`ip:${ip}`);
		if (wait > 0) {
			log('warn', 'reset.blocked', { ip });
			return fail(429, {
				error: `muitas tentativas; tente novamente em ${Math.ceil(wait / 60000)} min`,
				token
			});
		}
		if (password !== confirm) {
			return fail(400, { error: 'as senhas não coincidem', token });
		}
		const result = consumePasswordReset(getDb(), token, password);
		if (!result.ok) {
			recordFailure(`ip:${ip}`);
			log('warn', 'reset.failed', { ip });
			return fail(400, { error: result.reason, token });
		}
		recordSuccess(`ip:${ip}`);
		log('info', 'reset.ok', { ip });
		throw redirect(303, '/login?redefinida=1');
	}
};
