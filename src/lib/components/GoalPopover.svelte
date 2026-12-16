<script lang="ts">
	import PropPopover from './PropPopover.svelte';
	import { useT } from '#lib/prefs-context.ts';

	// Popup de Objetivo comum aos editores de item e projeto (vínculo gravado na hora).
	let {
		current,
		goals,
		show = true,
		open = false,
		ontoggle,
		onescape,
		onpick
	}: {
		current: number | null;
		goals: { id: number; name: string }[];
		show?: boolean;
		open?: boolean;
		ontoggle: () => void;
		onescape: () => void;
		onpick: (value: string) => void;
	} = $props();

	const t = useT();
	const summary = $derived(goals.find((g) => g.id === current)?.name ?? '');
</script>

<PropPopover
	id="goal"
	icon="goal"
	label={t('Objetivo')}
	value={summary}
	extra
	{show}
	{open}
	{ontoggle}
	{onescape}
>
	<div class="pbody" role="listbox" aria-label={t('Objetivo')}>
		<button type="button" role="option" class="opt" aria-selected={current == null} onclick={() => onpick('')}>
			{t('Nenhum')}{#if current == null}<span class="chk" aria-hidden="true">✓</span>{/if}
		</button>
		{#each goals as g (g.id)}
			<button type="button" role="option" class="opt" aria-selected={current === g.id} onclick={() => onpick(String(g.id))}>
				{g.name}{#if current === g.id}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
		{/each}
	</div>
</PropPopover>
