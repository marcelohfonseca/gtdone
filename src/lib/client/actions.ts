import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';

export const NETWORK_ERROR = 'Sem conexão com o servidor.';
export const BAD_RESPONSE_ERROR = 'Resposta inesperada do servidor.';

// Sessão expirada: o hooks redireciona o POST para /login ou /setup e o fetch
// segue o redirect — a resposta final não é uma action, é HTML da página pública.
export function isSessionExpired(res: Response): boolean {
	if (!res.redirected) return false;
	try {
		const path = new URL(res.url).pathname;
		return path === '/login' || path === '/setup';
	} catch {
		return false;
	}
}

// Todas as ações compartilhadas vivem em /inbox?/<nome>; devolve a mensagem de erro, se houver.
// Nunca rejeita: falha de rede e resposta não-action voltam como mensagem para o chamador exibir.
export async function postAction(
	name: string,
	data: Record<string, string | number | boolean | null | undefined | File>,
	path = '/inbox'
): Promise<string | null> {
	const body = new FormData();
	for (const [k, v] of Object.entries(data)) if (v != null) body.set(k, v instanceof File ? v : String(v));
	let res: Response;
	try {
		res = await fetch(`${path}?/${name}`, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
	} catch {
		return NETWORK_ERROR;
	}
	if (isSessionExpired(res)) {
		// Recarrega a rota: o hooks manda para o login sem depender do estado do cliente.
		window.location.assign(res.url);
		return null;
	}
	let result: ReturnType<typeof deserialize>;
	try {
		result = deserialize(await res.text());
	} catch {
		return BAD_RESPONSE_ERROR;
	}
	if (result.type === 'redirect') {
		const { goto } = await import('$app/navigation');
		await goto(result.location, { invalidateAll: true });
		return null;
	}
	if (result.type === 'failure') return String(result.data?.error ?? 'erro');
	if (result.type === 'error') return 'erro inesperado';
	await invalidateAll();
	return null;
}
