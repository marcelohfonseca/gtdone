import { describe, it, expect, afterEach } from 'vitest';
import { mailerConfigured, sendMail } from './mailer.ts';

// Credenciais só no ambiente: o teste manipula as variáveis e restaura no fim.
const ORIGINAL = {
	url: process.env.GTDONE_SMTP_URL,
	from: process.env.GTDONE_MAIL_FROM
};

afterEach(() => {
	process.env.GTDONE_SMTP_URL = ORIGINAL.url;
	process.env.GTDONE_MAIL_FROM = ORIGINAL.from;
});

describe('mailer', () => {
	it('mailerConfigured exige as duas variáveis juntas', () => {
		delete process.env.GTDONE_SMTP_URL;
		delete process.env.GTDONE_MAIL_FROM;
		expect(mailerConfigured()).toBe(false);
		process.env.GTDONE_SMTP_URL = 'smtp://user:pass@smtp.x.com:587';
		expect(mailerConfigured()).toBe(false);
		process.env.GTDONE_MAIL_FROM = 'gtdone@x.com';
		expect(mailerConfigured()).toBe(true);
	});

	it('sendMail sem configuração falha com aviso claro em vez de tentar enviar', async () => {
		delete process.env.GTDONE_SMTP_URL;
		await expect(sendMail({ to: 'eu@x.com', subject: 's', text: 't' })).rejects.toThrow('SMTP não configurado');
	});
});
