import { fail } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import { convertNamed, createNamed, deleteNamed, renameNamed, setNamedColor, type NamedKind } from '#lib/gtd/organize.ts';
import { getDb } from '#lib/server/db.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const kind = params.kind as NamedKind;
	return { kind };
};

function run(fn: (kind: NamedKind, fd: FormData) => void) {
	return async ({ request, params }: { request: Request; params: { kind: string } }) => {
		try {
			fn(params.kind as NamedKind, await request.formData());
			return { ok: true };
		} catch (e) {
			if (e instanceof GtdError) return fail(e.status, { error: e.message });
			throw e;
		}
	};
}

function fdId(fd: FormData, key = 'id'): number {
	const v = String(fd.get(key) ?? '');
	if (!/^[1-9]\d*$/.test(v)) throw new GtdError('identificador inválido');
	return Number(v);
}

export const actions: Actions = {
	create: run((kind, fd) => {
		createNamed(getDb(), kind, fd.get('name'));
	}),
	rename: run((kind, fd) => renameNamed(getDb(), kind, fdId(fd), fd.get('name'))),
	color: run((kind, fd) => {
		setNamedColor(getDb(), kind, fdId(fd), fd.get('color'));
	}),
	convert: run((kind, fd) => {
		if (kind !== 'tags' && kind !== 'contacts') throw new GtdError('operação inválida');
		convertNamed(getDb(), kind, fdId(fd));
	}),
	delete: run((kind, fd) => deleteNamed(getDb(), kind, fdId(fd)))
};
