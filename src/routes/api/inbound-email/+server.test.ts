import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A rota usa getDb (lazy): o banco de teste precisa existir antes do primeiro POST.
const dir = mkdtempSync(join(tmpdir(), 'gtdone-inbound-'));
process.env.GTDONE_DB_PATH = join(dir, 'test.db');

import { POST } from './+server.ts';
import { generateInboundToken, setAllowedSenders } from '#lib/gtd/integrations.ts';
import { listItems } from '#lib/gtd/items.ts';
import { MAX_FAILURES, resetRateLimits } from '#lib/auth/rate-limit.ts';
import { getDb } from '#lib/server/db.ts';
import { closeDatabase } from '#lib/db/client.ts';

const IP = '203.0.113.7';
let token = '';

function post(body: BodyInit, headers: Record<string, string> = {}, bearer?: string) {
	const h = { 'content-type': 'application/json', ...headers, ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) };
	return POST({
		request: new Request('http://localhost/api/inbound-email', { method: 'POST', headers: h, body }),
		getClientAddress: () => IP
	} as never);
}

beforeAll(() => {
	token = generateInboundToken(getDb());
	setAllowedSenders(getDb(), 'eu@x.com');
});
beforeEach(() => resetRateLimits());
afterAll(() => closeDatabase(getDb()));

describe('rota /api/inbound-email', () => {
	it('sem token: 401 e conta como falha', async () => {
		const res = await post('{}');
		expect(res.status).toBe(401);
	});

	it('token inválido repetido: 429 com Retry-After, e trava até o token válido', async () => {
		for (let i = 0; i < MAX_FAILURES; i++) await post('{}', {}, 'errado');
		const blocked = await post('{}', {}, 'errado');
		expect(blocked.status).toBe(429);
		expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
		// O bloqueio vale também para o token correto até a janela passar.
		const good = await post('{}', {}, token);
		expect(good.status).toBe(429);
	});

	it('token válido mas content-type errado: 415', async () => {
		const res = await post('{}', { 'content-type': 'text/plain' }, token);
		expect(res.status).toBe(415);
	});

	it('JSON inválido: 400', async () => {
		const res = await post('não é json', {}, token);
		expect(res.status).toBe(400);
	});

	it('corpo acima de 256 KB: 413', async () => {
		const big = 'x'.repeat(256 * 1024 + 1);
		const res = await post(big, {}, token);
		expect(res.status).toBe(413);
	});

	it('corpo acima de 256 KB sem content-length (chunked): 413 sem ler o resto', async () => {
		const chunk = 'x'.repeat(64 * 1024);
		const enc = new TextEncoder();
		const stream = new ReadableStream({
			start(c) {
				for (let i = 0; i < 6; i++) c.enqueue(enc.encode(chunk)); // 384 KB > teto
				c.close();
			}
		});
		const res = await POST({
			request: new Request('http://localhost/api/inbound-email', {
				method: 'POST',
				headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
				body: stream,
				// @ts-expect-error duplex é exigido pelo undici para body em stream
				duplex: 'half'
			}),
			getClientAddress: () => IP
		} as never);
		expect(res.status).toBe(413);
	});

	it('remetente fora da allow-list: 403', async () => {
		const res = await post(JSON.stringify({ from: 'intruso@x.com', subject: 'oi', text: '' }), {}, token);
		expect(res.status).toBe(403);
	});

	it('remetente autorizado: 201, item criado na Entrada', async () => {
		const res = await post(
			JSON.stringify({ From: 'Eu <eu@x.com>', Subject: 'Assunto do email', TextBody: 'corpo' }),
			{},
			token
		);
		expect(res.status).toBe(201);
		const body = (await res.json()) as { ok: boolean; id: number };
		expect(body.ok).toBe(true);
		const item = listItems(getDb(), 'inbox').find((i) => i.id === body.id);
		expect(item).toMatchObject({ title: 'Assunto do email', notes: 'corpo', state: 'inbox' });
	});
});
