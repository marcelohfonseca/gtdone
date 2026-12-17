import { describe, expect, it } from 'vitest';
import { LISTS } from '#lib/gtd/core.ts';
import { GO_KEYS, SHORTCUTS } from '#lib/shortcuts.ts';
import { ICONS } from '#lib/icons.ts';

describe('ícones da navegação', () => {
	it('toda lista tem um ícone com o mesmo nome', () => {
		for (const list of LISTS) expect(Object.keys(ICONS)).toContain(list);
	});

	it('todo ícone tem formas válidas', () => {
		for (const [name, shapes] of Object.entries(ICONS)) {
			expect(shapes.length, name).toBeGreaterThan(0);
			for (const shape of shapes) {
				if ('d' in shape) expect(shape.d, name).toMatch(/^M/);
			}
		}
	});
});

describe('atalhos da barra lateral', () => {
	it('"[" recolhe a barra e não colide com os atalhos de navegação', () => {
		expect(SHORTCUTS.some((s) => s.keys === '[')).toBe(true);
		expect(GO_KEYS['[']).toBeUndefined();
	});
});
