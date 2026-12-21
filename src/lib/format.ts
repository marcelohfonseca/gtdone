import { daysBetween, parseDateInput, parseRecurrence, startOfTodayUtc, toDateInput } from '#lib/gtd/core.ts';
import { translate } from '#lib/i18n/index.ts';

export const TIME_OPTIONS = [
	{ value: 2, label: '2 min' },
	{ value: 5, label: '5 min' },
	{ value: 15, label: '15 min' },
	{ value: 30, label: '30 min' },
	{ value: 60, label: '1 h' },
	{ value: 120, label: '2 h' },
	{ value: 240, label: '4 h' },
	{ value: 1440, label: '1 d' },
	{ value: 2880, label: '2 d' },
	{ value: 4320, label: '3 d' },
	{ value: 10080, label: '1 wk' },
	{ value: 20160, label: '2 wk' },
	{ value: 30240, label: '3+ wk' }
];

export const TIME_FILTER_OPTIONS = [
	...TIME_OPTIONS.slice(0, -1),
	{ value: 10, label: '10 min' },
	{ value: 45, label: '45 min' },
	{ value: 480, label: '8 h' },
	{ value: 30240, label: '3 wk' }
].sort((a, b) => a.value - b.value);

export const ENERGY_LABEL = { low: 'Baixa', medium: 'Média', high: 'Alta' } as const;

export type DateFormat = 'dmy' | 'mdy' | 'ymd';

export function formatDay(ms: number, format: DateFormat = 'dmy'): string {
	const [y, m, d] = toDateInput(ms).split('-');
	if (format === 'mdy') return `${m}/${d}/${y}`;
	if (format === 'ymd') return `${y}-${m}-${d}`;
	return `${d}/${m}/${y}`;
}

export function dueInfo(
	due: number | null,
	today: number,
	opts: { format?: DateFormat; absolute?: boolean; lang?: string } = {}
): { text: string; late: boolean } | null {
	if (due == null) return null;
	const diff = daysBetween(today, due);
	if (opts.absolute) return { text: formatDay(due, opts.format), late: diff < 0 };
	const t = (text: string, n?: number) => translate(opts.lang ?? 'pt-BR', text, n == null ? undefined : { n });
	if (diff < 0) return { text: t(diff === -1 ? '{n} dia de atraso' : '{n} dias de atraso', -diff), late: true };
	if (diff === 0) return { text: t('Hoje'), late: false };
	if (diff === 1) return { text: t('Amanhã'), late: false };
	return { text: formatDay(due, opts.format), late: false };
}

// Máscara coerente com os rótulos de "Formato de data" nas Configurações.
export function dayFormatHint(format: DateFormat = 'dmy', lang = 'pt-BR'): string {
	const y = lang === 'en-US' ? 'YYYY' : 'AAAA';
	if (format === 'mdy') return `MM/DD/${y}`;
	if (format === 'ymd') return `${y}-MM-DD`;
	return `DD/MM/${y}`;
}

// Atalhos de data dos editores (popups de Prazo/Início). O rótulo em português é a
// chave de tradução; "Hoje" é o dia local, como o resto do app.
export const QUICK_DAYS: [string, number][] = [
	['Hoje', 0],
	['Amanhã', 1],
	['Em 1 semana', 7]
];
export const quickDay = (n: number) => toDateInput(startOfTodayUtc() + n * 86_400_000);

// Rótulo de valor para inputs de data (iso AAAA-MM-DD ou vazio).
export function dayLabel(iso: string, format: DateFormat = 'dmy'): string {
	return iso ? formatDay(parseDateInput(iso) as number, format) : '';
}

// Rótulo de início exibido na linha do item: mês abreviado, ano só quando difere do atual.
export function startDayLabel(ms: number, today: number, format: DateFormat = 'dmy', lang = 'pt-BR'): string {
	if (format === 'ymd') return formatDay(ms, 'ymd');
	const sameYear = new Date(ms).getUTCFullYear() === new Date(today).getUTCFullYear();
	const month = new Intl.DateTimeFormat(lang, { timeZone: 'UTC', month: 'short' })
		.format(ms)
		.replace('.', '');
	const day = new Date(ms).getUTCDate();
	const year = sameYear ? '' : ` ${new Date(ms).getUTCFullYear()}`;
	const label = format === 'mdy' ? `${month} ${day}` : `${day} ${month}`;
	return `${label.charAt(0).toUpperCase()}${label.slice(1)}${year}`;
}

// Converte texto digitado no formato da preferência (ou ISO direto) para AAAA-MM-DD.
// Retorna null quando não dá para interpretar; dias impossíveis (ex.: 31/02) são rejeitados.
export function dayTextToIso(text: string, format: DateFormat = 'dmy'): string | null {
	const raw = text.trim();
	if (!raw) return null;
	if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
	if (format === 'ymd') return null; // ymd já é coberto pela forma ISO acima
	const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(raw);
	if (!m) return null;
	let day = Number(m[1]);
	let month = Number(m[2]);
	if (format === 'mdy') [day, month] = [month, day];
	let year = Number(m[3]);
	if (year < 100) year += 2000;
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day) return null;
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function minutesLabel(m: number | null, lang = 'pt-BR'): string {
	if (m == null) return '';
	const option = TIME_OPTIONS.find((o) => o.value === m);
	if (option) return translate(lang, option.label);
	return m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`;
}

// Só http(s): evita javascript: e afins; vírgula/pontuação final não entram no link.
export function extractLinks(text: string): string[] {
	const found = text.match(/https?:\/\/[^\s<>"']+/g) ?? [];
	return [...new Set(found.map((u) => u.replace(/[.,;:!?)\]]+$/, '')))];
}

export function linkHost(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

const WEEKDAYS_LABEL = {
	'pt-BR': ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
	'en-US': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};

export function recurrenceLabel(raw: string | null, lang = 'pt-BR', format: DateFormat = 'ymd'): string {
	if (!raw) return '';
	const rule = parseRecurrence(raw);
	if (!rule) return '';
	const { unit, every } = rule;
	const en = lang === 'en-US';
	const names: Record<string, [string, string, string, string]> = {
		daily: ['dia', 'dias', 'day', 'days'],
		weekly: ['semana', 'semanas', 'week', 'weeks'],
		monthly: ['mês', 'meses', 'month', 'months'],
		yearly: ['ano', 'anos', 'year', 'years']
	};
	const [one, many, enOne, enMany] = names[unit];
	let text: string;
	if (en) text = every === 1 ? `Every ${enOne}` : `Every ${every} ${enMany}`;
	else if (every !== 1) text = `A cada ${every} ${many}`;
	else text = `${unit === 'weekly' ? 'Toda' : 'Todo'} ${one}`;
	const labels = WEEKDAYS_LABEL[en ? 'en-US' : 'pt-BR'];
	if (rule.weekdays?.length) text += ` (${rule.weekdays.map((d) => labels[d]).join(', ')})`;
	if (rule.after) text += en ? ' · after completion' : ' · após a conclusão';
	if (rule.until != null) text += en ? ` · until ${formatDay(rule.until, format)}` : ` · até ${formatDay(rule.until, format)}`;
	if (rule.count != null) text += en ? ` · ${rule.count} more` : ` · mais ${rule.count}`;
	return text;
}


type TextItem = {
	title: string;
	notes: string;
	state: string;
	kind: string;
	dueAt: number | null;
	projectName: string | null;
	contactName: string | null;
	tags: string[];
	checklist: { title: string; done: boolean }[];
};

// Texto simples (markdown leve) para colar em outros apps.
export function itemsAsText(items: TextItem[], format: DateFormat = 'dmy', lang = 'pt-BR'): string {
	const en = lang === 'en-US';
	return items
		.map((i) => {
			const box = i.kind === 'reference' ? '-' : i.state === 'completed' ? '- [x]' : '- [ ]';
			const meta = [
				i.contactName && `${en ? 'with' : 'com'} ${i.contactName}`,
				i.projectName && `${en ? 'project' : 'projeto'}: ${i.projectName}`,
				i.dueAt != null && `${en ? 'due' : 'prazo'}: ${formatDay(i.dueAt, format)}`,
				...i.tags.map((t) => `#${t}`)
			].filter(Boolean);
			const lines = [`${box} ${i.title}${meta.length ? ` (${meta.join(' · ')})` : ''}`];
			if (i.notes.trim()) lines.push(...i.notes.trim().split('\n').map((l) => `    ${l}`));
			for (const c of i.checklist) lines.push(`    ${c.done ? '- [x]' : '- [ ]'} ${c.title}`);
			return lines.join('\n');
		})
		.join('\n');
}

// Em http (fora de localhost) navigator.clipboard não existe; cai para execCommand.
export async function copyText(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard && window.isSecureContext) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		/* tenta o plano B */
	}
	const ta = document.createElement('textarea');
	ta.value = text;
	ta.style.position = 'fixed';
	ta.style.opacity = '0';
	document.body.appendChild(ta);
	ta.select();
	const ok = document.execCommand('copy');
	ta.remove();
	return ok;
}
