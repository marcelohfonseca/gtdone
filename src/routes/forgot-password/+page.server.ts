import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db.ts';
import { createPasswordReset, deleteExpiredPasswordResets } from '#lib/auth/reset.ts';
import { recordFailure, recordSuccess, retryAfterMs } from '#lib/auth/rate-limit.ts';
import { mailerConfigured, sendMail } from '#lib/server/mailer.ts';
import { log } from '#lib/server/log.ts';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session) throw redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, url, getClientAddress }) => {
		const data = await request.formData();
		const email = String(data.get('email') ?? '');
		const ip = getClientAddress();
		const keys = [`ip:${ip}`, `email:${email.toLowerCase().trim()}`];
		const wait = Math.max(...keys.map((k) => retryAfterMs(k)));
		if (wait > 0) {
			log('warn', 'forgot.blocked', { ip });
			return fail(429, {
				error: `muitas tentativas; tente novamente em ${Math.ceil(wait / 60000)} min`,
				email
			});
		}
		const smtpReady = mailerConfigured();
		if (!smtpReady && !dev) {
			log('warn', 'forgot.smtp-missing', { ip });
			return fail(400, {
				error: 'SMTP não configurado (GTDONE_SMTP_URL e GTDONE_MAIL_FROM)',
				email
			});
		}
		const result = createPasswordReset(getDb(), email);
		if (!result.ok) {
			// Resposta idêntica à de sucesso: não revela se o email está cadastrado.
			keys.forEach((k) => recordFailure(k));
			log('warn', 'forgot.not-found', { ip });
			return { enviado: true };
		}
		if (!smtpReady) {
			// Dev sem SMTP: entrega o link na resposta para o fluxo poder ser testado localmente.
			keys.forEach(recordSuccess);
			deleteExpiredPasswordResets(getDb());
			log('info', 'forgot.dev-link', { ip });
			return { enviado: true, devLink: `${url.origin}/reset-password?token=${result.token}` };
		}
		try {
			await sendMail({
				to: result.email,
				subject: 'GTDone — redefinição de senha',
				text: [
					'Você pediu a redefinição da sua senha do GTDone.',
					'',
					'Use o link abaixo para definir uma nova senha (expira em 1 hora):',
					'',
					`${url.origin}/reset-password?token=${result.token}`,
					'',
					'Se você não fez esse pedido, ignore este email.'
				].join('\n')
			});
		} catch (err) {
			log('error', 'forgot.send-failed', {
				ip,
				message: err instanceof Error ? err.message : 'erro desconhecido'
			});
			return fail(502, { error: 'falha ao enviar o email; tente novamente', email });
		}
		keys.forEach(recordSuccess);
		deleteExpiredPasswordResets(getDb());
		log('info', 'forgot.sent', { ip });
		return { enviado: true };
	}
};
