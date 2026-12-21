// Conjunto único de ícones da navegação: grade 24×24, traço de 1,8, pontas e junções arredondadas,
// sem preenchimento, cor herdada (currentColor) — por isso acompanham qualquer tema e cor de destaque.
// As chaves das listas coincidem com os nomes de `ListName`. Cada ícone é uma lista de formas: caminho (`d`), círculo (`c`: cx, cy, r) ou retângulo (`r`: x, y, w, h, rx).
export type Shape = { d: string } | { c: [number, number, number] } | { r: [number, number, number, number, number] };

const CALENDAR = 'M4 10h16M9 3v4M15 3v4';

export const ICONS = {
	// Listas (a chave é o nome da lista)
	inbox: [
		{ d: 'M22 12h-6l-2 3h-4l-2-3H2' },
		{ d: 'M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z' }
	],
	next: [{ c: [12, 12, 9] }, { d: 'M12 8l4 4-4 4M8 12h8' }],
	later: [{ d: 'M6 6l6 6-6 6M13 6l6 6-6 6' }],
	waiting: [
		{ d: 'M5 22h14M5 2h14' },
		{ d: 'M17 22v-4.17a2 2 0 00-.59-1.41L12 12l-4.41 4.41A2 2 0 007 17.83V22' },
		{ d: 'M7 2v4.17a2 2 0 00.59 1.41L12 12l4.41-4.41A2 2 0 0017 6.17V2' }
	],
	scheduled: [
		{ d: 'M21 7.5V6a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h3.5' },
		{ d: 'M16 2v4M8 2v4M3 10h5M17.5 17.5L16 16.3V14' },
		{ c: [16, 16, 6] }
	],
	someday: [
		{ d: 'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 006 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5' },
		{ d: 'M9 18h6M10 22h4' }
	],
	focus: [{ d: 'M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95L12 2.5z' }],
	logbook: [{ c: [12, 12, 9] }, { d: 'M8.5 12.5l2.5 2.5 4.5-5' }],
	trash: [{ d: 'M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6' }],

	// Visualizações e atalhos
	calendar: [{ r: [4, 5, 16, 15, 2] }, { d: CALENDAR }, { d: 'M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01' }],
	kanban: [{ r: [3, 3, 18, 18, 2] }, { d: 'M8 7v7M12 7v4M16 7v9' }],
	reference: [{ d: 'M4 19.5v-15A2.5 2.5 0 016.5 2H19a1 1 0 011 1v18a1 1 0 01-1 1H6.5a1 1 0 010-5H20' }],
	review: [
		{ d: 'M3 12a9 9 0 019-9 9.75 9.75 0 016.74 2.74L21 8M21 3v5h-5' },
		{ d: 'M21 12a9 9 0 01-9 9 9.75 9.75 0 01-6.74-2.74L3 16M8 16H3v5' }
	],

	// Seções
	project: [{ d: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z' }],
	goal: [{ c: [12, 12, 9] }, { c: [12, 12, 5] }, { c: [12, 12, 1] }],

	tag: [{ d: 'M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z' }, { d: 'M7 7h.01' }],
	user: [{ d: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2' }, { c: [12, 7, 4] }],
	area: [{ r: [3, 3, 7, 7, 1.5] }, { r: [14, 3, 7, 7, 1.5] }, { r: [14, 14, 7, 7, 1.5] }, { r: [3, 14, 7, 7, 1.5] }],

	// Marcadores e controles
	edit: [{ d: 'M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z' }],
	link: [
		{ d: 'M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71' },
		{ d: 'M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71' }
	],
	checklist: [{ d: 'M3 7l2 2 4-4M3 17l2 2 4-4M13 6h8M13 12h8M13 18h8' }],
	repeat: [{ d: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3' }],
	play: [{ d: 'M7 4.5v15l12-7.5z' }],
	sliders: [
		{ d: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1' },
		{ c: [15, 6, 2] },
		{ c: [9, 12, 2] },
		{ c: [17, 18, 2] }
	],
	copy: [{ r: [9, 9, 13, 13, 2] }, { d: 'M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1' }],
	print: [{ d: 'M6 9V2h12v7' }, { d: 'M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2' }, { r: [6, 14, 12, 8, 1] }],
	select: [{ r: [3, 3, 18, 18, 4] }, { d: 'M8 12.5l3 3 5-6' }],
	// Recolher/expandir todos os grupos limitados da lista: chevrons convergindo (recolher) e divergindo (expandir).
	'collapse-all': [{ d: 'M7 4.5l5 5 5-5' }, { d: 'M7 19.5l5-5 5 5' }],
	'expand-all': [{ d: 'M7 9.5l5-5 5 5' }, { d: 'M7 14.5l5 5 5-5' }],
	check: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }],
	close: [{ d: 'M6 6l12 12M18 6L6 18' }],
	plus: [{ d: 'M12 5v14M5 12h14' }],
	'arrow-left': [{ d: 'M19 12H5M11 6l-6 6 6 6' }],
	'arrow-right': [{ d: 'M5 12h14M13 6l6 6-6 6' }],
	'chevron-left': [{ d: 'M15 6l-6 6 6 6' }],
	'chevron-down': [{ d: 'M6 9l6 6 6-6' }],
	'chevron-right': [{ d: 'M9 6l6 6-6 6' }],
	'panel-close': [{ r: [3, 3, 18, 18, 2] }, { d: 'M9 3v18M16 15l-3-3 3-3' }],
	'panel-open': [{ r: [3, 3, 18, 18, 2] }, { d: 'M9 3v18M14 9l3 3-3 3' }],
	menu: [{ d: 'M4 6h16M4 12h16M4 18h16' }],
	ellipsis: [{ c: [5, 12, 1.1] }, { c: [12, 12, 1.1] }, { c: [19, 12, 1.1] }],
	search: [{ c: [11, 11, 6] }, { d: 'M15.5 15.5L20 20' }],
	gear: [
		{
			d: 'M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z'
		},
		{ c: [12, 12, 3] }
	],
	logout: [{ d: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4' }, { d: 'M16 17l5-5-5-5' }, { d: 'M21 12H9' }],
	sort: [{ d: 'M11 6h9M11 12h6M11 18h3' }, { d: 'M5 4v16M2 17l3 3 3-3' }]
} as const satisfies Record<string, readonly Shape[]>;

export type IconName = keyof typeof ICONS;
