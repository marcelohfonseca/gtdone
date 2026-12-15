<script lang="ts">
	import { postAction } from '#lib/client/actions.ts';
	import { toDateInput, parseDateInput, startOfTodayUtc } from '#lib/gtd/core.ts';
	import { formatDay } from '#lib/format.ts';
	import type { Goal } from '#lib/gtd/goals.ts';
	import EditorCard from './EditorCard.svelte';
	import Icon from './Icon.svelte';
	import PropPopover from './PropPopover.svelte';
	import { createDirty, createEditorUi } from './editor-ui.svelte.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	const t = useT();
	const prefs = usePrefs();

	type Named = { id: number; name: string; color?: string | null };
	let { goal: g, areas, onclose }: { goal: Goal; areas: Named[]; onclose: () => void } = $props();

	let error = $state('');
	let busy = $state(false);

	// svelte-ignore state_referenced_locally
	let name = $state(g.name);
	// svelte-ignore state_referenced_locally
	let description = $state(g.description);
	// svelte-ignore state_referenced_locally
	let dueAt = $state(toDateInput(g.dueAt));
	// svelte-ignore state_referenced_locally
	let areaId = $state(g.areaId == null ? '' : String(g.areaId));

	const area = $derived(areas.find((a) => String(a.id) === areaId));
	const areaColor = $derived(area?.color ?? null);

	// Alterações pendentes (a partir do estado, não do DOM) e comportamento comum dos editores.
	let form = $state<HTMLFormElement>();
	const current = $derived(JSON.stringify([name, description, dueAt, areaId]));
	const tracker = createDirty(() => current);
	const dirty = $derived(tracker.dirty);
	const ui = createEditorUi({
		form: () => form,
		dirty: () => dirty,
		onclose: () => onclose(),
		confirmDiscard: () => confirm(t('Descartar as alterações?'))
	});

	const DAY = 86_400_000;
	const quickDay = (n: number) => toDateInput(startOfTodayUtc() + n * DAY);
	const QUICK: [string, number][] = [
		['Hoje', 0],
		['Amanhã', 1],
		['Em 1 semana', 7]
	];
	const dayLabel = (iso: string) => (iso ? formatDay(parseDateInput(iso) as number, prefs().dateFormat) : '');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		// O servidor lê a área do campo de tags (objetivos só aceitam área); vazio remove a área.
		const err = await postAction('updateGoal', {
			id: g.id,
			name,
			description,
			dueAt,
			tags: area ? `!${area.name}` : ''
		});
		busy = false;
		if (err) error = err;
		else onclose();
	}
</script>

<svelte:window onpointerdown={ui.onPointerDown} onclick={ui.onClick} onkeydown={ui.onKeydown} />

{#snippet main()}
	<div class="head">
		<span class="mark"><Icon name="goal" size={20} /></span>
		<!-- svelte-ignore a11y_autofocus -->
		<input class="titlein" bind:value={name} required autofocus aria-label={t('Nome')} />
	</div>
	<textarea class="notes" bind:value={description} rows="3" placeholder={t('Descrição')}></textarea>
	{#if dirty}
		<div class="actions">
			<button type="submit" disabled={busy}>{t('Salvar')}</button>
			<button type="button" class="ghost" onclick={onclose}>{t('Cancelar')}</button>
		</div>
	{/if}
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
{/snippet}

{#snippet side()}
	<PropPopover id="area" icon="area" label={t('Área')} value={area?.name ?? ''} open={ui.panel === 'area'} ontoggle={() => ui.toggle('area')} onescape={() => ui.closePanel()}>
		<div class="pbody" role="listbox" aria-label={t('Área')}>
			<button type="button" role="option" class="opt" aria-selected={areaId === ''} onclick={() => { areaId = ''; ui.closePanel(); }}>
				{t('Nenhuma')}{#if areaId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
			{#each areas as a (a.id)}
				<button type="button" role="option" class="opt" aria-selected={areaId === String(a.id)} onclick={() => { areaId = String(a.id); ui.closePanel(); }}>
					<span class="dot sq" style:--c={a.color}></span>{a.name}{#if areaId === String(a.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
				</button>
			{/each}
		</div>
	</PropPopover>

	<PropPopover id="due" icon="due" label={t('Prazo')} value={dayLabel(dueAt)} open={ui.panel === 'due'} ontoggle={() => ui.toggle('due')} onescape={() => ui.closePanel()}>
		<div class="pbody pad">
			<div class="quick">
				{#each QUICK as [label, n] (n)}
					<button type="button" class="chip-btn" onclick={() => { dueAt = quickDay(n); ui.closePanel(); }}>{t(label)}</button>
				{/each}
			</div>
			<input type="date" data-autofocus bind:value={dueAt} aria-label={t('Prazo')} />
			{#if dueAt}<button type="button" class="opt danger" onclick={() => { dueAt = ''; ui.closePanel(); }}>{t('Remover data')}</button>{/if}
		</div>
	</PropPopover>
{/snippet}

<EditorCard bind:form {areaColor} onsubmit={submit} onclose={ui.closeClicked} {main} {side} />

<style>
	.mark {
		display: inline-flex;
		flex: none;
		color: var(--muted);
	}
</style>
