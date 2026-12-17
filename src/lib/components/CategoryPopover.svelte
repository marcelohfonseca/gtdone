<script lang="ts">
	import Icon from './Icon.svelte';
	import PropPopover from './PropPopover.svelte';
	import { useT } from '#lib/prefs-context.ts';

	// Popup de Categoria de Algum dia comum aos editores de item e projeto
	// (lista + "Nova categoria…" via callback de criação).
	let {
		catId,
		categories,
		show = true,
		open = false,
		disabled = false,
		ontoggle,
		onescape,
		onpick,
		oncreate
	}: {
		catId: string;
		categories: { id: number; name: string }[];
		show?: boolean;
		open?: boolean;
		disabled?: boolean;
		ontoggle: () => void;
		onescape: () => void;
		onpick: (id: string) => void;
		oncreate: () => void;
	} = $props();

	const t = useT();
	const summary = $derived(categories.find((c) => String(c.id) === catId)?.name ?? '');
</script>

<PropPopover
	id="category"
	icon="category"
	label={t('Categoria')}
	value={summary}
	extra
	{show}
	{disabled}
	{open}
	{ontoggle}
	{onescape}
>
	<div class="pbody" role="listbox" aria-label={t('Categoria')}>
		<button type="button" role="option" class="opt" aria-selected={catId === ''} onclick={() => onpick('')}>
			{t('Sem categoria')}{#if catId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
		</button>
		{#each categories as c (c.id)}
			<button type="button" role="option" class="opt" aria-selected={catId === String(c.id)} onclick={() => onpick(String(c.id))}>
				{c.name}{#if catId === String(c.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
		{/each}
		<button type="button" role="option" class="opt" aria-selected="false" onclick={oncreate}>
			<Icon name="plus" size={14} /> {t('Nova categoria…')}
		</button>
	</div>
</PropPopover>
