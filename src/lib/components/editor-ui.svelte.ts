import { tick, untrack } from 'svelte';

type EditorUiOptions = {
	form: () => HTMLFormElement | undefined;
	dirty: () => boolean;
	readOnly?: () => boolean;
	onclose: () => void;
	confirmDiscard: () => boolean;
};

// Comportamento comum dos editores em cartão (item e projeto): um popup aberto por vez, fechamento
// por Esc / clique fora quando não há alterações, e Ctrl/Cmd+Enter para salvar.
export function createEditorUi(o: EditorUiOptions) {
	let panel = $state('');
	let sub = $state('');
	// Só no layout estreito: propriedades secundárias ficam atrás do "···" (as preenchidas aparecem sempre).
	let more = $state(false);

	function toggle(key: string) {
		panel = panel === key ? '' : key;
		sub = '';
	}
	function closePanel(restoreFocus = true) {
		const key = panel;
		panel = '';
		sub = '';
		if (restoreFocus && key) {
			void tick().then(() => o.form()?.querySelector<HTMLElement>(`.prop[data-key="${key}"]`)?.focus());
		}
	}
	function tryClose() {
		if (!o.dirty()) o.onclose();
	}
	function closeClicked() {
		if (!o.dirty() || o.confirmDiscard()) o.onclose();
	}

	// O clique que ABRE o editor borbulha até o window após o mount síncrono do Svelte 5;
	// só fecha por clique externo quando o pointerdown também ocorreu fora do form (o
	// pointerdown de abertura acontece antes do mount) e é um clique real (detail > 0).
	// O pointerdown também registra se o toque foi numa propriedade/popup: o alvo do clique pode
	// já ter saído do DOM (ex.: opção que fecha o popup), então não dá para testá-lo depois.
	let outsideArmed = false;
	let downInAnchor = false;
	function onPointerDown(e: PointerEvent) {
		const target = e.target as Element;
		const form = o.form();
		outsideArmed = form != null && !form.contains(target);
		downInAnchor = !!target.closest?.('.anchor');
	}
	function onClick(e: MouseEvent) {
		const armed = outsideArmed && e.detail > 0;
		outsideArmed = false;
		if (panel && !downInAnchor) return closePanel(false);
		const form = o.form();
		if (armed && form && !form.contains(e.target as Node)) tryClose();
	}
	function onKeydown(e: KeyboardEvent) {
		const form = o.form();
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && o.dirty() && !o.readOnly?.() && form?.contains(e.target as Node)) {
			e.preventDefault();
			form.requestSubmit();
			return;
		}
		if (e.key !== 'Escape') return;
		if (panel) return closePanel();
		tryClose();
	}

	return {
		get panel() {
			return panel;
		},
		set panel(v: string) {
			panel = v;
		},
		get sub() {
			return sub;
		},
		set sub(v: string) {
			sub = v;
		},
		get more() {
			return more;
		},
		set more(v: boolean) {
			more = v;
		},
		toggle,
		closePanel,
		tryClose,
		closeClicked,
		onPointerDown,
		onClick,
		onKeydown
	};
}

// "Tem alterações": compara o estado atual (serializado) com o do primeiro render do editor.
// Deve ser chamada durante a inicialização do componente.
export function createDirty(current: () => string) {
	let baseline = $state<string | null>(null);
	$effect(() => {
		baseline = untrack(current);
	});
	return {
		get dirty() {
			return baseline !== null && current() !== baseline;
		}
	};
}

// Criação de categoria de Algum dia, compartilhada pelos editores de item e projeto:
// pergunta o nome, posta a action e seleciona a categoria criada.
export function createCategoryCreate(o: {
	translate: (key: string) => string;
	post: (name: string) => Promise<string | null>;
	categories: () => { id: number; name: string }[];
	oncreated: (id: string) => void;
	onerror: (message: string) => void;
}) {
	return async function newCategory() {
		const name = prompt(o.translate('Nome da categoria:'))?.trim();
		if (!name) return;
		const err = await o.post(name);
		if (err) return void o.onerror(err);
		const made = o.categories().find((c) => c.name.toLowerCase() === name.toLowerCase());
		if (made) o.oncreated(String(made.id));
	};
}

// Regra comum de Início dos editores: data futura em estado "de lista" agenda;
// sem data, o agendado volta ao estado base. O servidor segue arbitrárando via resolveState.
export function nextStartState(
	state: string,
	value: string,
	todayIso: string,
	listStates: readonly string[],
	fallback: string
): string {
	if (value && value > todayIso && listStates.includes(state)) return 'scheduled';
	if (!value && state === 'scheduled') return fallback;
	return state;
}
