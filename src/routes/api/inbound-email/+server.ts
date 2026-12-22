import { json } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import { captureFromEmail, verifyInboundToken } from '#lib/gtd/integrations.ts';
import { recordFailure, recordSuccess, retryAfterMs } from '#lib/auth/rate-limit.ts';
import { getDb } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

const MAX_BODY = 256 * 1024;

// Lê o body com teto real: recusa sem materializar o resto do stream — o
// content-length cobre remetentes normais, o corte na leitura cobre chunked.
async function readBody(request: Request): Promise<string | null> {
	const declared = Number(request.headers.get('content-length') ?? '0');
	if (declared > MAX_BODY) return null;
	if (!request.body) return '';
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		if (!value) continue;
		total += value.byteLength;
		if (total > MAX_BODY) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value instanceof Uint8Array ? value : Buffer.from(String(value)));
	}
	return Buffer.concat(chunks).toString('utf8');
}

const pick = (o: Record<string, unknown>, ...keys: string[]) => keys.map((k) => o[k]).find((v) => v != null);

// Aceita só JSON (isento do CSRF de formulários) nos formatos de Postmark e genérico {from, subject, text}.
// Sem sessão: tentativas de token fracassadas são limitadas por IP, como no login.
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const key = `inbound:${getClientAddress()}`;
	const retry = retryAfterMs(key);
	if (retry > 0) {
		return json({ error: 'muitas tentativas; tente novamente mais tarde' }, {
			status: 429,
			headers: { 'Retry-After': String(Math.ceil(retry / 1000)) }
		});
	}
	const auth = request.headers.get('authorization') ?? '';
	const token = auth.startsWith('Bearer ') ? auth.slice(7) : (request.headers.get('x-gtdone-token') ?? '');
	if (!verifyInboundToken(getDb(), token)) {
		recordFailure(key);
		return json({ error: 'não autorizado' }, { status: 401 });
	}
	recordSuccess(key);
	if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
		return json({ error: 'envie application/json' }, { status: 415 });
	}
	const raw = await readBody(request);
	if (raw == null) return json({ error: 'mensagem grande demais' }, { status: 413 });
	let body: Record<string, unknown>;
	try {
		body = JSON.parse(raw);
		if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error();
	} catch {
		return json({ error: 'JSON inválido' }, { status: 400 });
	}
	try {
		const id = captureFromEmail(getDb(), {
			from: pick(body, 'from', 'From', 'sender'),
			subject: pick(body, 'subject', 'Subject'),
			text: pick(body, 'text', 'TextBody', 'body')
		});
		return json({ ok: true, id }, { status: 201 });
	} catch (e) {
		if (e instanceof GtdError) return json({ error: e.message }, { status: e.status });
		throw e;
	}
};
