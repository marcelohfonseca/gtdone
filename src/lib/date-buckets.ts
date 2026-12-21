// Faixas de data compartilhadas (Diário e Lixeira): conclusões e exclusões
// agrupadas por idade. Puro e sem DOM, para ser testado em Node — os rótulos
// ficam em português (chave de tradução), como no resto do app.
const DAY = 86_400_000;

export const DATE_BUCKETS = [
	{ key: 'd7', label: 'Últimos 7 dias' },
	{ key: 'd15', label: 'Últimos 15 dias' },
	{ key: 'd30', label: 'Últimos 30 dias' },
	{ key: 'older', label: 'Mais antigos' }
] as const;

export type DateBucketKey = (typeof DATE_BUCKETS)[number]['key'];

// Idade em dias do carimbo (0 = hoje), a partir da meia-noite UTC do dia.
export function dayAge(stamp: number, today: number): number {
	const d = new Date(stamp);
	const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
	return Math.round((today - day) / DAY);
}

/**
 * Faixa para um carimbo: Últimos 7 dias (hoje e 6 anteriores), Últimos 15 dias
 * (8º–15º), Últimos 30 dias (16º–30º) e o restante em "Mais antigos". Sem
 * carimbo (não deveria ocorrer) cai no final.
 */
export function dateBucketKey(stamp: number | null, today: number): DateBucketKey {
	const age = stamp == null ? Infinity : dayAge(stamp, today);
	if (age < 7) return 'd7';
	if (age < 15) return 'd15';
	if (age < 30) return 'd30';
	return 'older';
}

/**
 * Dias restantes na lixeira antes da exclusão definitiva (0 = sai na próxima
 * limpeza); null quando a retenção é infinita (guardar tudo). O carimbo é o
 * mesmo que a purga usa: `updated_at` do item / `completed_at` do projeto no
 * momento em que entrou na lixeira.
 */
export function daysUntilPurge(trashedAt: number, retentionDays: number, today: number): number | null {
	if (!(retentionDays > 0)) return null;
	return Math.max(0, retentionDays - dayAge(trashedAt, today));
}
