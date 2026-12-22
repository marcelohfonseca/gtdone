<script lang="ts">
	import DateField from './DateField.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { startOfTodayUtc, toDateInput } from '#lib/gtd/core.ts';

	import type { Mode } from '#lib/modes.ts';
	import { useT } from '#lib/prefs-context.ts';

	const t = useT();

	let { mode = $bindable() }: { mode: Mode | null } = $props();

	let dialog: HTMLDialogElement | undefined = $state();
	let title = $state('');
	let extra = $state('');
	let error = $state('');
	let busy = $state(false);

	$effect(() => {
		if (mode && dialog && !dialog.open) {
			title = '';
			extra = '';
			error = '';
			dialog.showModal();
		}
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		// Dois Enter rápidos não criam duplicatas.
		if (!mode || busy) return;
		busy = true;
		try {
			let err: string | null;
			if (mode.kind === 'project') {
				err = await postAction('createProject', { name: title, desiredOutcome: extra });
			} else if (mode.kind === 'goal') {
				err = await postAction('createGoal', { name: title, description: extra });
			} else if (mode.kind === 'tag') {
				err = await postAction('create', { name: title }, '/manage/tags');
			} else {
				err = await postAction('capture', {
					title,
					quick: '1',
					state: mode.state,
					starred: 'starred' in mode && mode.starred ? '1' : '0',
					startsAt: mode.state === 'scheduled' ? extra : undefined
				});
			}
			if (err) error = err;
			else dialog?.close();
		} finally {
			busy = false;
		}
	}
</script>

<dialog bind:this={dialog} onclose={() => (mode = null)}>
	{#if mode}
		<form onsubmit={submit}>
			<h2>{t(mode.label)}</h2>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:value={title}
				autofocus
				required
				placeholder={mode.kind === 'project' ? t('Nome do projeto') : mode.kind === 'tag' ? t('Nome da tag') : mode.kind === 'goal' ? t('Nome do objetivo') : t('Título')}
			/>
			{#if mode.kind === 'project'}
				<input bind:value={extra} placeholder={t('Resultado desejado (opcional)')} />
			{:else if mode.kind === 'goal'}
				<input bind:value={extra} placeholder={t('Descrição (opcional)')} />
			{:else if mode.state === 'scheduled'}
				<!-- "Hoje" é o dia local (ms de meia-noite UTC), não o instante atual. -->
				<DateField bind:value={extra} required picker label={t('Data de início')} min={toDateInput(startOfTodayUtc())} />
			{/if}
			{#if error}<p class="error">{t.msg(error)}</p>{/if}
			<div class="actions">
				<button type="submit" disabled={busy}>{t('Criar')}</button>
				<button type="button" class="ghost" onclick={() => dialog?.close()}>{t('Cancelar')}</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	dialog {
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		width: min(28rem, 92vw);
		padding: 1.25rem;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.55);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	.error {
		color: var(--danger);
		margin: 0;
	}
</style>
