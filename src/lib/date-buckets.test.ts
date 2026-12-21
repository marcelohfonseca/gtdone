import { describe, expect, it } from 'vitest';
import { DATE_BUCKETS, dateBucketKey, dayAge, daysUntilPurge } from './date-buckets.ts';

const DAY = 86_400_000;
const TODAY = Date.UTC(2026, 11, 21); // 2026-12-21, meia-noite UTC

describe('dayAge', () => {
	it('conta a partir da meia-noite UTC do dia do carimbo (0 = hoje)', () => {
		expect(dayAge(TODAY + 20 * 3600_000, TODAY)).toBe(0); // hoje à noite
		expect(dayAge(TODAY, TODAY)).toBe(0);
		expect(dayAge(TODAY - 6 * DAY, TODAY)).toBe(6);
	});
});

describe('dateBucketKey', () => {
	it('últimos 7 dias: hoje e os 6 dias anteriores', () => {
		expect(dateBucketKey(TODAY, TODAY)).toBe('d7');
		expect(dateBucketKey(TODAY - 6 * DAY + 3600_000, TODAY)).toBe('d7');
		expect(dateBucketKey(TODAY - 6 * DAY, TODAY)).toBe('d7');
	});

	it('últimos 15 dias: do 7º ao 14º dia atrás', () => {
		expect(dateBucketKey(TODAY - 7 * DAY, TODAY)).toBe('d15');
		expect(dateBucketKey(TODAY - 14 * DAY, TODAY)).toBe('d15');
	});

	it('últimos 30 dias: do 15º ao 29º dia atrás', () => {
		expect(dateBucketKey(TODAY - 15 * DAY, TODAY)).toBe('d30');
		expect(dateBucketKey(TODAY - 29 * DAY, TODAY)).toBe('d30');
	});

	it('mais antigos a partir de 30 dias', () => {
		expect(dateBucketKey(TODAY - 30 * DAY, TODAY)).toBe('older');
		expect(dateBucketKey(TODAY - 400 * DAY, TODAY)).toBe('older');
	});

	it('sem carimbo cai no final (não deveria ocorrer)', () => {
		expect(dateBucketKey(null, TODAY)).toBe('older');
	});

	it('as faixas seguem a ordem de exibição (Diário e Lixeira)', () => {
		expect(DATE_BUCKETS.map((b) => b.key)).toEqual(['d7', 'd15', 'd30', 'older']);
	});
});

describe('daysUntilPurge', () => {
	it('retenção padrão de 30 dias: excluído hoje tem os 30 dias pela frente', () => {
		expect(daysUntilPurge(TODAY, 30, TODAY)).toBe(30);
		expect(daysUntilPurge(TODAY - 29 * DAY, 30, TODAY)).toBe(1);
	});

	it('no prazo ou além dele: sai na próxima limpeza (0)', () => {
		expect(daysUntilPurge(TODAY - 30 * DAY, 30, TODAY)).toBe(0);
		expect(daysUntilPurge(TODAY - 60 * DAY, 30, TODAY)).toBe(0);
	});

	it('retenção 0 (guardar tudo) não tem contagem', () => {
		expect(daysUntilPurge(TODAY, 0, TODAY)).toBeNull();
	});
});
