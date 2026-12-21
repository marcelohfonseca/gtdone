<script lang="ts">
	import { dayFormatHint, dayTextToIso, formatDay, type DateFormat } from '#lib/format.ts';
	import { usePrefs } from '#lib/prefs-context.ts';

	// Entrada de data no formato da preferência (dateFormat): o input nativo
	// type="date" renderiza no locale do navegador (mm/dd/yyyy num browser
	// en-US) e ignora a preferência. O contrato é o mesmo do nativo — value é
	// ISO "AAAA-MM-DD" ou vazio; texto inválido não altera o value.
	let {
		value = $bindable(''),
		format,
		min,
		required = false,
		invalid = $bindable(false),
		label,
		focusmark = false,
		oncommit
	}: {
		value?: string;
		format?: DateFormat;
		/** ISO mínimo aceito (ex.: hoje, na captura de agendadas). */
		min?: string;
		required?: boolean;
		/** Verdadeiro enquanto o texto digitado não valida — bindável. */
		invalid?: boolean;
		label: string;
		/** Marca data-autofocus para o foco dos popups (PropPopover). */
		focusmark?: boolean;
		/** Disparado só quando o commit muda o valor (ISO ou vazio). */
		oncommit?: (iso: string) => void;
	} = $props();

	const prefs = usePrefs();
	const fmt = $derived(format ?? prefs().dateFormat);
	const hint = $derived(dayFormatHint(fmt, prefs().lang));
	const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

	// Digitando mostra o texto cru; fora disso (e válido), a data no formato da preferência.
	let text = $state('');
	let focused = $state(false);
	const shown = $derived(focused || invalid ? text : value ? formatDay(toMs(value), fmt) : '');

	function commit() {
		const raw = text.trim();
		if (!raw) {
			invalid = false;
			if (value !== '') {
				value = '';
				oncommit?.('');
			}
			return;
		}
		const iso = dayTextToIso(raw, fmt);
		if (iso == null || (min != null && iso < min)) {
			invalid = true;
			return;
		}
		invalid = false;
		if (iso !== value) {
			value = iso;
			oncommit?.(iso);
		}
	}

	let el: HTMLInputElement | undefined = $state();
	// Foco exposto para quem faz bind:this (o diálogo de reagendar do layout).
	export function focus() {
		el?.focus();
	}
</script>

<input
	bind:this={el}
	class="datefield"
	class:invalid
	type="text"
	inputmode="numeric"
	autocomplete="off"
	value={shown}
	placeholder={hint}
	title={hint}
	{required}
	aria-label={label}
	aria-invalid={invalid || undefined}
	data-autofocus={focusmark || undefined}
	onfocus={() => {
		focused = true;
		// Inválido preserva o texto para o usuário corrigir.
		if (!invalid) text = value ? formatDay(toMs(value), fmt) : '';
	}}
	oninput={(e) => (text = e.currentTarget.value)}
	onblur={() => {
		focused = false;
		commit();
	}}
	onkeydown={(e) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			commit();
			if (!invalid) e.currentTarget.blur();
		}
	}}
/>

<style>
	/* Só o estado de erro é daqui: a caixa em si herda o estilo do contexto. */
	input.datefield.invalid,
	input.datefield.invalid:focus {
		border-color: var(--danger);
		color: var(--danger);
	}
</style>
