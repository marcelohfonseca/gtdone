<script lang="ts">
	import DateField from './DateField.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { startOfTodayUtc, toDateInput } from '#lib/gtd/core.ts';
	import { useT } from '#lib/prefs-context.ts';

	const t = useT();

	let {
		listState,
		starred = false,
		placeholder = 'Adicionar item… (Enter para criar)',
		projectId
	}: { listState: string; starred?: boolean; placeholder?: string; projectId?: number } = $props();

	let title = $state('');
	let startsAt = $state('');
	let error = $state('');
	let busy = $state(false);
	let input: HTMLInputElement | undefined = $state();

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		// Dois Enter rápidos não criam itens duplicados.
		if (busy || !title.trim()) return;
		busy = true;
		try {
			const err = await postAction('capture', {
				title,
				quick: '1',
				state: listState,
				projectId,
				starred: starred ? '1' : '0',
				startsAt: listState === 'scheduled' ? startsAt : undefined
			});
			error = err ?? '';
			if (!err) {
				title = '';
				input?.focus();
			}
		} finally {
			busy = false;
		}
	}
</script>

<form class="rapid" onsubmit={submit}>
	<input
		bind:this={input}
		bind:value={title}
		placeholder={t(placeholder)}
		aria-label={t('Novo item')}
		onkeydown={(e) => e.key === 'Escape' && ((title = ''), input?.blur())}
	/>
	{#if listState === 'scheduled'}
		<!-- "Hoje" é o dia local (ms de meia-noite UTC), não o instante atual. -->
		<DateField bind:value={startsAt} min={toDateInput(startOfTodayUtc())} required picker label={t('Data de início')} />
	{/if}
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<style>
	.rapid {
		display: flex;
		gap: 0.6rem;
		margin-bottom: 1.25rem;
	}
	.rapid input:first-child {
		flex: 1;
	}
	/* Entrada minimalista: sem caixa, só o filete embaixo — a cor de destaque marca o foco. */
	.rapid input:first-child,
	.rapid :global(input.datefield) {
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.rapid input:first-child:focus,
	.rapid :global(input.datefield):focus {
		border-bottom-color: var(--accent);
	}
	.error {
		color: var(--danger);
		font-size: 0.9rem;
	}
</style>
