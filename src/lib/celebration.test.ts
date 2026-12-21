import { describe, expect, it } from 'vitest';
import { celebrationFor } from './celebration.ts';

describe('celebração de conclusão', () => {
	it('preferências desligadas: nada acontece', () => {
		for (const kind of ['item', 'project', 'goal'] as const) {
			expect(celebrationFor(kind, 'off', 'off')).toEqual({ sound: null, confetti: false });
		}
	});

	it('som toca para qualquer conclusão', () => {
		expect(celebrationFor('item', 'ding', 'off')).toEqual({ sound: 'ding', confetti: false });
		expect(celebrationFor('project', 'chime', 'off')).toEqual({ sound: 'chime', confetti: false });
		expect(celebrationFor('goal', 'pop', 'off')).toEqual({ sound: 'pop', confetti: false });
	});

	it('confete só em projetos e objetivos, nunca em ações', () => {
		expect(celebrationFor('item', 'off', 'on').confetti).toBe(false);
		expect(celebrationFor('project', 'off', 'on').confetti).toBe(true);
		expect(celebrationFor('goal', 'off', 'on').confetti).toBe(true);
	});

	it('valores fora das opções caem no "nada"', () => {
		expect(celebrationFor('project', 'disco', 'sim')).toEqual({ sound: null, confetti: false });
	});
});
