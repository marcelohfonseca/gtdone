import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// O hooks resolve a sessão via getDb (lazy): o banco precisa existir antes da primeira chamada.
const dir = mkdtempSync(join(tmpdir(), 'gtdone-hooks-'));
process.env.GTDONE_DB_PATH = join(dir, 'test.db');

import { handle } from './hooks.server.ts';
import { getDb } from '#lib/server/db.ts';
import { closeDatabase } from '#lib/db/client.ts';
import { setupAccount } from '#lib/auth/account.ts';
import { createSession } from '#lib/auth/sessions.ts';
import { SESSION_COOKIE } from '#lib/auth/constants.ts';

type Result = { redirected: string | null; html: string; locals: Record<string, unknown> };

// Evento mínimo: o hooks usa cookies.get, url.pathname e resolve com transformPageChunk.
async function call(path: string, cookies: Record<string, string> = {}): Promise<Result> {
	const locals: Record<string, unknown> = {};
	const event = {
		url: new URL(`http://localhost${path}`),
		cookies: { get: (k: string) => cookies[k] },
		locals,
		resolve: async (_e: unknown, opts?: { transformPageChunk?: (c: { html: string }) => string }) => {
			const html = '<html lang="en"><body></body></html>';
			return opts?.transformPageChunk ? opts.transformPageChunk({ html }) : html;
		}
	};
	try {
		const html = (await handle({ event: event as never, resolve: event.resolve } as never)) as unknown as string;
		return { redirected: null, html, locals };
	} catch (e) {
		const err = e as { location?: string };
		return { redirected: err.location ?? null, html: '', locals };
	}
}

afterAll(() => closeDatabase(getDb()));

describe('hooks: gate de autenticação', () => {
	it('sem conta, rota protegida redireciona para /setup', async () => {
		expect((await call('/inbox')).redirected).toBe('/setup');
	});

	it('com conta e sem sessão: protegidas vão para /login, públicas passam', async () => {
		setupAccount(getDb(), 'eu@x.com', 'senha12345');
		expect((await call('/inbox')).redirected).toBe('/login');
		expect((await call('/login')).redirected).toBeNull();
		expect((await call('/forgot-password')).redirected).toBeNull();
		expect((await call('/reset-password')).redirected).toBeNull();
	});

	it('com sessão: resolve, expõe locals.session e aplica preferências no html', async () => {
		const token = createSession(getDb(), 1);
		const r = await call('/inbox', { [SESSION_COOKIE]: token });
		expect(r.redirected).toBeNull();
		// A tabela guarda sha256(token), não o token em claro.
		expect(r.locals.session).toMatchObject({ id: createHash('sha256').update(token).digest('hex'), user_id: 1 });
		expect(r.html).toContain('lang="pt-BR"');
		expect(r.html).toContain('data-theme="dark"');
		expect(r.html).toContain('data-content-alignment="center"');
	});

	it('sessão em rota pública volta para /', async () => {
		const token = createSession(getDb(), 1);
		expect((await call('/login', { [SESSION_COOKIE]: token })).redirected).toBe('/');
	});

	it('/api/inbound-email não exige sessão', async () => {
		expect((await call('/api/inbound-email')).redirected).toBeNull();
	});
});
