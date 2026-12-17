import { describe, it, expect } from 'vitest';
import { params } from './index.ts';

// Standard Schema: o validate fica dentro da chave '~standard'.
type Result = { value: unknown } | { issues: unknown[] };
type Standard = { '~standard': { validate: (v: unknown) => Result } };
const validate = (m: Standard) => m['~standard'].validate;

describe('matchers de rota', () => {
	it('list aceita nomes de lista válidos e rejeita o resto', () => {
		expect(validate(params.list)('inbox')).toEqual({ value: 'inbox' });
		expect(validate(params.list)('focus')).toEqual({ value: 'focus' });
		expect(validate(params.list)('logbook')).toEqual({ value: 'logbook' });
		expect('issues' in validate(params.list)('foo')).toBe(true);
		expect('issues' in validate(params.list)('')).toBe(true);
	});

	it('kind aceita áreas, contextos e pessoas; rejeita o resto', () => {
		expect(validate(params.kind)('areas')).toEqual({ value: 'areas' });
		expect(validate(params.kind)('tags')).toEqual({ value: 'tags' });
		expect(validate(params.kind)('contacts')).toEqual({ value: 'contacts' });
		expect('issues' in validate(params.kind)('goals')).toBe(true);
	});

	it('id aceita inteiros positivos e rejeita o resto com 404', () => {
		expect(validate(params.id)('42')).toEqual({ value: '42' });
		for (const bad of ['', 'abc', '0', '-1', '1.5', ' 1', '1x']) {
			expect('issues' in validate(params.id)(bad)).toBe(true);
		}
	});
});
