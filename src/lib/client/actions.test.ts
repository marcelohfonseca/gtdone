import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Módulos do SvelteKit substituídos: só o contrato que postAction usa.
vi.mock('$app/forms', () => ({ deserialize: (text: string) => JSON.parse(text) }));
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(async () => {})
}));

import { postAction } from './actions.ts';
import { goto, invalidateAll } from '$app/navigation';

function stubFetch(payload: unknown, status = 200) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'text/plain' } }))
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
});
