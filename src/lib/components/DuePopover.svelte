<script lang="ts">
	import DateField from './DateField.svelte';
	import PropPopover from './PropPopover.svelte';
	import { QUICK_DAYS, dayLabel, quickDay } from '#lib/format.ts';
	import { useT } from '#lib/prefs-context.ts';
	import type { DateFormat } from '#lib/format.ts';

	// Popup de Prazo comum aos três editores: atalhos, campo de data e remoção.
	let {
		value = $bindable(''),
		format = 'dmy',
		open = false,
		disabled = false,
		ontoggle,
		onescape,
		onclose
	}: {
		value?: string;
		format?: DateFormat;
		open?: boolean;
		disabled?: boolean;
		ontoggle: () => void;
		onescape: () => void;
		onclose: () => void;
	} = $props();

	const t = useT();
</script>

<PropPopover
	id="due"
	icon="due"
	label={t('Prazo')}
	value={dayLabel(value, format)}
	{disabled}
	{open}
	{ontoggle}
	{onescape}
>
	<div class="pbody pad">
		<div class="quick">
			{#each QUICK_DAYS as [label, n] (n)}
				<button type="button" class="chip-btn" onclick={() => { value = quickDay(n); onclose(); }}>{t(label)}</button>
			{/each}
		</div>
		<DateField {format} focusmark bind:value label={t('Prazo')} />
		{#if value}<button type="button" class="opt danger" onclick={() => { value = ''; onclose(); }}>{t('Remover data')}</button>{/if}
	</div>
</PropPopover>
