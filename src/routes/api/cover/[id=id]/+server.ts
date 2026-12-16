import { error } from '@sveltejs/kit';
import { getCover } from '#lib/gtd/covers.ts';
import { getDb } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

// Serve a capa de um projeto ou objetivo atrás de sessão (o hook cuida do acesso; rota não é pública).
// A UI embute ?v=<updated_at> para invalidar o cache do browser quando a capa muda; ?kind=goal seleciona objetivos.
export const GET: RequestHandler = ({ params, url }) => {
	const kind = url.searchParams.get('kind') === 'goal' ? 'goal' : 'project';
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) error(400, 'id inválido');
	const cover = getCover(getDb(), kind, id);
	if (!cover) error(404, 'sem capa');
	return new Response(new Blob([new Uint8Array(cover.bytes)], { type: cover.mime }), {
		headers: {
			'content-type': cover.mime,
			'cache-control': 'private, max-age=86400, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};
