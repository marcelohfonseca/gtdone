import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Módulos do SvelteKit substituídos: só o contrato que postAction usa.
vi.mock('$app/forms', () => ({ deserialize: (text: string) => JSON.parse(text) }));
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(async () => {})
}));

import { postAction, isSessionExpired, NETWORK_ERROR, BAD_RESPONSE_ERROR } from './actions.ts';
import { goto, invalidateAll } from '$app/navigation';

function stubFetch(payload: unknown, status = 200) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'text/plain' } }))
	);
}

function stubFetchRaw(text: string) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(text, { status: 200, headers: { 'content-type': 'text/html' } }))
	);
}

beforeEach(() => {
	vi.clearAllMocks();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('postAction', () => {
	it('sucesso: posta contra a action, invalida e devolve null', async () => {
		stubFetch({ type: 'success' });
		expect(await postAction('capture', { title: 'x' })).toBeNull();
		expect(fetch).toHaveBeenCalledWith('/inbox?/capture', expect.objectContaining({ method: 'POST' }));
		expect(invalidateAll).toHaveBeenCalledTimes(1);
	});

	it('failure: devolve a mensagem de erro do servidor sem invalidar', async () => {
		stubFetch({ type: 'failure', data: { error: 'lista inválida' } });
		expect(await postAction('move', { id: 1, state: 'next' })).toBe('lista inválida');
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('redirect: navega para o destino e devolve null', async () => {
		stubFetch({ type: 'redirect', location: '/projects/3' });
		expect(await postAction('toProject', { id: 1 })).toBeNull();
		expect(goto).toHaveBeenCalledWith('/projects/3', { invalidateAll: true });
	});

	it('error: devolve a mensagem genérica', async () => {
		stubFetch({ type: 'error' });
		expect(await postAction('trash', { id: 1 })).toBe('erro inesperado');
	});

	it('nunca rejeita: falha de rede (VPN caiu) devolve mensagem de conexão', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('fetch failed');
			})
		);
		await expect(postAction('capture', { title: 'x' })).resolves.toBe(NETWORK_ERROR);
	});

	it('resposta não-action (HTML) devolve mensagem legível em vez de lançar', async () => {
		stubFetchRaw('<html>não é uma action</html>');
		await expect(postAction('capture', { title: 'x' })).resolves.toBe(BAD_RESPONSE_ERROR);
		expect(invalidateAll).not.toHaveBeenCalled();
	});
});

describe('isSessionExpired', () => {
	it('detecta redirect do hooks para login/setup', () => {
		expect(isSessionExpired({ redirected: true, url: 'https://x/login' } as unknown as Response)).toBe(true);
		expect(isSessionExpired({ redirected: true, url: 'https://x/setup' } as unknown as Response)).toBe(true);
	});

	it('ignora redirect para outras rotas e respostas sem redirect', () => {
		expect(isSessionExpired({ redirected: true, url: 'https://x/inbox' } as unknown as Response)).toBe(false);
		expect(isSessionExpired({ redirected: false, url: 'https://x/login' } as unknown as Response)).toBe(false);
	});

	it('URL malformada não lança', () => {
		expect(isSessionExpired({ redirected: true, url: '::inválida::' } as unknown as Response)).toBe(false);
	});
});

describe('postAction: sessão expirada', () => {
	it('recarrega a rota do login e devolve null', async () => {
		const assign = vi.fn();
		vi.stubGlobal('window', { location: { assign } });
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => ({ redirected: true, url: 'https://x/login', text: async () => '' }) as unknown as Response)
		);
		await expect(postAction('edit', { id: 1 })).resolves.toBeNull();
		expect(assign).toHaveBeenCalledWith('https://x/login');
	});
});
