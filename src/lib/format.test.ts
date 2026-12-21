import { describe, expect, it } from 'vitest';
import {
	TIME_FILTER_OPTIONS,
	TIME_OPTIONS,
	dayFormatHint,
	dayLabel,
	dayTextToIso,
	dueInfo,
	extractLinks,
	formatDay,
	linkHost,
	minutesLabel,
	quickDay,
	recurrenceLabel,
	startDayLabel
} from './format.ts';
import { startOfTodayUtc, toDateInput } from '#lib/gtd/core.ts';

describe('estimativas de tempo', () => {
	it('oferece a escala de estimativas solicitada', () => {
		expect(TIME_OPTIONS.map((o) => o.value)).toEqual([
			2, 5, 15, 30, 60, 120, 240, 1440, 2880, 4320, 10080, 20160, 30240
		]);
		expect(TIME_OPTIONS.map((o) => o.label)).toEqual([
			'2 min', '5 min', '15 min', '30 min', '1 h', '2 h', '4 h', '1 d', '2 d', '3 d', '1 wk', '2 wk', '3+ wk'
		]);
	});

	it('formata novas, antigas e localizadas estimativas', () => {
		expect(minutesLabel(1440)).toBe('1 d');
		expect(minutesLabel(30240)).toBe('3+ wk');
		expect(minutesLabel(10)).toBe('10 min');
		expect(minutesLabel(45)).toBe('45 min');
		expect(minutesLabel(480)).toBe('8 h');
		expect(minutesLabel(10080, 'en-US')).toBe('1 wk');
	});

	it('mantém opções antigas e limites próprios para filtro de tempo', () => {
		expect(TIME_FILTER_OPTIONS.map((o) => o.value)).toContain(10);
		expect(TIME_FILTER_OPTIONS.map((o) => o.value)).toContain(45);
		expect(TIME_FILTER_OPTIONS.map((o) => o.value)).toContain(480);
		expect(TIME_FILTER_OPTIONS.find((o) => o.value === 30240)?.label).toBe('3 wk');
	});
});

describe('formato de data por preferência', () => {
	const d = Date.UTC(2026, 11, 14); // 14 de dezembro de 2026

	it('formata o dia em dmy, mdy e ymd', () => {
		expect(formatDay(d, 'dmy')).toBe('14/12/2026');
		expect(formatDay(d, 'mdy')).toBe('12/14/2026');
		expect(formatDay(d, 'ymd')).toBe('2026-12-14');
	});

	it('mostra a máscara coerente com os rótulos das Configurações', () => {
		expect(dayFormatHint('dmy')).toBe('DD/MM/AAAA');
		expect(dayFormatHint('mdy')).toBe('MM/DD/AAAA');
		expect(dayFormatHint('ymd')).toBe('AAAA-MM-DD');
		// Em inglês o ano é YYYY — a máscara acompanha o idioma (placeholder do DateField).
		expect(dayFormatHint('dmy', 'en-US')).toBe('DD/MM/YYYY');
		expect(dayFormatHint('mdy', 'en-US')).toBe('MM/DD/YYYY');
		expect(dayFormatHint('ymd', 'en-US')).toBe('YYYY-MM-DD');
	});

	it('converte texto digitado no formato da preferência para ISO', () => {
		expect(dayTextToIso('14/12/2026', 'dmy')).toBe('2026-12-14');
		expect(dayTextToIso('14/12/26', 'dmy')).toBe('2026-12-14');
		expect(dayTextToIso('12/14/2026', 'mdy')).toBe('2026-12-14');
		expect(dayTextToIso('2026-12-14', 'mdy')).toBe('2026-12-14');
		expect(dayTextToIso('2026-12-14', 'ymd')).toBe('2026-12-14');
	});

	it('rejeita texto fora do formato ou datas impossíveis', () => {
		expect(dayTextToIso('31/02/2026', 'dmy')).toBeNull();
		expect(dayTextToIso('14/13/2026', 'dmy')).toBeNull();
		expect(dayTextToIso('12/14/2026', 'dmy')).toBeNull();
		expect(dayTextToIso('14/12', 'dmy')).toBeNull();
		expect(dayTextToIso('14/12/2026', 'ymd')).toBeNull();
		expect(dayTextToIso('', 'dmy')).toBeNull();
	});

	it('exibe o fim da recorrência no formato escolhido', () => {
		const rule = 'weekly:1;until=2026-12-31';
		expect(recurrenceLabel(rule, 'pt-BR', 'dmy')).toContain('até 31/12/2026');
		expect(recurrenceLabel(rule, 'en-US', 'mdy')).toContain('until 12/31/2026');
		expect(recurrenceLabel(rule, 'pt-BR')).toContain('até 2026-12-31');
	});
});

describe('atalhos e rótulos de data dos editores', () => {
	it('quickDay conta a partir do dia local de hoje', () => {
		expect(quickDay(0)).toBe(toDateInput(startOfTodayUtc()));
		expect(quickDay(7)).toBe(toDateInput(startOfTodayUtc() + 7 * 86_400_000));
	});

	it('dayLabel rotula inputs de data e vira vazio sem data', () => {
		expect(dayLabel('2026-12-16', 'dmy')).toBe('16/12/2026');
		expect(dayLabel('2026-12-16', 'mdy')).toBe('12/16/2026');
		expect(dayLabel('', 'dmy')).toBe('');
	});

	it('startDayLabel abrevia o mês e só mostra o ano quando difere', () => {
		const today = Date.UTC(2026, 5, 10);
		expect(startDayLabel(Date.UTC(2026, 11, 16), today, 'dmy', 'pt-BR')).toBe('16 dez');
		expect(startDayLabel(Date.UTC(2027, 0, 2), today, 'dmy', 'pt-BR')).toBe('2 jan 2027');
		expect(startDayLabel(Date.UTC(2027, 0, 2), today, 'mdy', 'pt-BR')).toBe('Jan 2 2027');
		expect(startDayLabel(Date.UTC(2027, 0, 2), today, 'ymd', 'pt-BR')).toBe('2027-01-02');
	});
});

describe('prazos e links', () => {
	it('dueInfo marca atraso, hoje e amanhã, e respeita o formato absoluto', () => {
		const today = Date.UTC(2026, 11, 16);
		expect(dueInfo(null, today)).toBeNull();
		expect(dueInfo(today - 3 * 86_400_000, today)).toEqual({ text: '3 dias de atraso', late: true });
		expect(dueInfo(today, today)).toEqual({ text: 'Hoje', late: false });
		expect(dueInfo(today + 86_400_000, today)).toEqual({ text: 'Amanhã', late: false });
		expect(dueInfo(today + 5 * 86_400_000, today, { format: 'dmy' })).toEqual({ text: '21/12/2026', late: false });
		expect(dueInfo(today - 3 * 86_400_000, today, { absolute: true, format: 'mdy' })).toEqual({
			text: '12/13/2026',
			late: true
		});
		expect(dueInfo(today - 2 * 86_400_000, today, { lang: 'en-US' })).toEqual({ text: '2 days overdue', late: true });
	});

	it('extractLinks acha urls no texto e linkHost extrai o domínio', () => {
		const text = 'veja https://exemplo.com/a/b e http://outro.org/x, mas não x.com';
		expect(extractLinks(text)).toEqual(['https://exemplo.com/a/b', 'http://outro.org/x']);
		expect(linkHost('https://exemplo.com/a/b')).toBe('exemplo.com');
		expect(extractLinks('sem links aqui')).toEqual([]);
	});
});
