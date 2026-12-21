<script lang="ts">
	import Icon from './Icon.svelte';
	import { dayKey } from '#lib/calendar.ts';
	import { startOfTodayUtc } from '#lib/gtd/core.ts';
	import { dayFormatHint, dayTextToIso, formatDay, type DateFormat } from '#lib/format.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	// Entrada de data no formato da preferência (dateFormat): o input nativo
	// type="date" renderiza no locale do navegador (mm/dd/yyyy num browser
	// en-US) e ignora a preferência. O contrato é o mesmo do nativo — value é
	// ISO "AAAA-MM-DD" ou vazio; texto inválido não altera o value.
	// Com `picker`, focar/clicar no campo abre um mini calendário (criação em
	// Agendadas: nome → Tab → data → escolher o dia).
	let {
		value = $bindable(''),
		format,
		min,
		required = false,
		invalid = $bindable(false),
		picker = false,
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
		/** Abre o mini calendário ao focar o campo. */
		picker?: boolean;
		label: string;
		/** Marca data-autofocus para o foco dos popups (PropPopover). */
		focusmark?: boolean;
		/** Disparado só quando o commit muda o valor (ISO ou vazio). */
		oncommit?: (iso: string) => void;
	} = $props();

	const t = useT();
	const prefs = usePrefs();
	const fmt = $derived(format ?? prefs().dateFormat);
	const hint = $derived(dayFormatHint(fmt, prefs().lang));
	const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
	const DAY = 86_400_000;

	// Digitando mostra o texto cru; fora disso (e válido), a data no formato da preferência.
	let text = $state('');
	let focused = $state(false);
	const shown = $derived(focused || invalid ? text : value ? formatDay(toMs(value), fmt) : '');

	// Mini calendário: mês em exibição (ms do primeiro dia) e guarda contra
	// reabrir no foco que a própria escolha do dia devolve ao campo.
	let calOpen = $state(false);
	let view = $state<number | null>(null);
	let reopening = false;
	const today = $derived(startOfTodayUtc());
	const weekStart = $derived(prefs().weekStart === 'sunday' ? 0 : 1);

	const loc = $derived(prefs().lang);
	const monthLabel = $derived.by(() => {
		if (view == null) return '';
		const raw = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(view);
		return raw.charAt(0).toUpperCase() + raw.slice(1);
	});
	const dayTitle = (ms: number) =>
		new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(ms);

	// Grade de 6 semanas a partir do início da semana (pref weekStart) do dia 1.
	const gridStart = $derived.by(() => {
		if (view == null) return null;
		const back = (new Date(view).getUTCDay() - weekStart + 7) % 7;
		return view - back * DAY;
	});
	const dows = $derived.by(() => {
		if (gridStart == null) return [];
		const f = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' });
		return Array.from({ length: 7 }, (_, i) => f.format(gridStart + i * DAY));
	});
	const days = $derived.by(() =>
		gridStart == null ? [] : (Array.from({ length: 42 }, (_, i) => gridStart + i * DAY) as number[])
	);
	const inView = (ms: number) => view != null && new Date(ms).getUTCMonth() === new Date(view).getUTCMonth();
	const shiftMonth = (dir: number) => {
		if (view == null) return;
		const d = new Date(view);
		view = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + dir, 1);
	};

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

	function pick(iso: string) {
		if (iso !== value) {
			value = iso;
			oncommit?.(iso);
		}
		invalid = false;
		text = '';
		calOpen = false;
		// Devolve o foco ao campo sem reabrir o calendário.
		reopening = true;
		el?.focus();
	}

	function onfieldfocus() {
		focused = true;
		// Inválido preserva o texto para o usuário corrigir.
		if (!invalid) text = value ? formatDay(toMs(value), fmt) : '';
		if (picker && !reopening) {
			calOpen = true;
			const d = value ? toMs(value) : today;
			view = Date.UTC(new Date(d).getUTCFullYear(), new Date(d).getUTCMonth(), 1);
		}
		reopening = false;
	}

	let el: HTMLInputElement | undefined = $state();
	let wrap: HTMLDivElement | undefined = $state();
	// Foco exposto para quem faz bind:this (o diálogo de reagendar do layout).
	export function focus() {
		el?.focus();
	}
</script>

<svelte:window
	onpointerdown={(e) => {
		if (calOpen && wrap && !wrap.contains(e.target as Node)) calOpen = false;
	}}
/>

<div class="df" bind:this={wrap}>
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
		onfocus={onfieldfocus}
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
			} else if (e.key === 'Escape' && calOpen) {
				e.preventDefault();
				e.stopPropagation();
				calOpen = false;
			}
		}}
	/>
	{#if picker && calOpen}
		<div class="cal" role="group" aria-label={t('Calendário')}>
			<header>
				<button type="button" class="nav" aria-label={t('Anterior')} onclick={() => shiftMonth(-1)}><Icon name="chevron-left" size={14} /></button>
				<strong>{monthLabel}</strong>
				<button type="button" class="nav" aria-label={t('Próximo')} onclick={() => shiftMonth(1)}><Icon name="chevron-right" size={14} /></button>
			</header>
			<div class="dows" aria-hidden="true">
				{#each dows as d (d)}<span>{d}</span>{/each}
			</div>
			<div class="days">
				{#each days as d (d)}
					{@const iso = dayKey(d)}
					<button
						type="button"
						class="day"
						class:on={iso === value}
						class:today={d === today}
						class:off={!inView(d)}
						disabled={min != null && iso < min}
						aria-label={dayTitle(d)}
						onclick={() => pick(iso)}
					>
						{new Date(d).getUTCDate()}
					</button>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.df {
		position: relative;
	}
	/* Só o estado de erro é daqui: a caixa em si herda o estilo do contexto. */
	input.datefield.invalid,
	input.datefield.invalid:focus {
		border-color: var(--danger);
		color: var(--danger);
	}

	/* Mini calendário no visual dos menus do cabeçalho (MenuSelect). */
	.cal {
		position: absolute;
		z-index: 30;
		top: calc(100% + 4px);
		left: 0;
		box-sizing: border-box;
		width: max-content;
		padding: 0.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
		animation: cal-in 0.12s ease-out;
	}
	@keyframes cal-in {
		from {
			opacity: 0;
			transform: translateY(-2px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cal {
			animation: none;
		}
	}
	.cal header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		padding: 0 0.15rem;
	}
	.cal header strong {
		font-size: 0.85rem;
	}
	.cal .nav {
		display: inline-grid;
		place-items: center;
		width: 1.6rem;
		height: 1.6rem;
		padding: 0;
		background: none;
		border: 0;
		border-radius: 999px;
		color: var(--muted);
		cursor: pointer;
	}
	.cal .nav:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.cal .nav:focus-visible,
	.cal .day:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.dows,
	.days {
		display: grid;
		grid-template-columns: repeat(7, 1.9rem);
		gap: 2px;
	}
	.dows span {
		text-align: center;
		font-size: 0.72rem;
		color: var(--muted);
		text-transform: capitalize;
		line-height: 1.9rem;
	}
	.cal .day {
		height: 1.9rem;
		padding: 0;
		background: none;
		border: 0;
		border-radius: 999px;
		color: var(--text);
		font-size: 0.8rem;
		line-height: 1;
		cursor: pointer;
	}
	.cal .day:hover:not(:disabled) {
		background: var(--surface-2);
	}
	.cal .day.off {
		opacity: 0.45;
	}
	.cal .day:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.cal .day.today {
		color: var(--accent);
		font-weight: 700;
	}
	.cal .day.on {
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 600;
	}
</style>
