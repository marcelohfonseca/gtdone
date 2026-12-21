// Matizes nomeadas: áreas, contextos, pessoas e o destaque guardam o NOME da cor
// ('blue', 'green'…), e cada tema traduz o nome no seu tom próprio via var(--hue-<nome>).
// Hex personalizado (legado ou escolhido no seletor livre) passa direto.
export const HUES = ['green', 'blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'teal', 'gray'] as const;
export type Hue = (typeof HUES)[number];

export const HUE_LABEL: Record<Hue, string> = {
	green: 'verde',
	blue: 'azul',
	purple: 'roxo',
	pink: 'rosa',
	red: 'vermelho',
	orange: 'laranja',
	yellow: 'amarelo',
	teal: 'turquesa',
	gray: 'cinza'
};

export const isHue = (v: unknown): v is Hue => typeof v === 'string' && (HUES as readonly string[]).includes(v);

// Cor armazenada (nome de matiz ou hex) → valor CSS para style: a matiz vira var(--hue-…).
export function tintCss(color: string | null | undefined): string | null {
	if (color == null || color === '') return null;
	return isHue(color) ? `var(--hue-${color})` : color;
}
