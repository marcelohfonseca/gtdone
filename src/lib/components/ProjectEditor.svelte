<script lang="ts">
	import { page } from '$app/state';
	import { postAction } from '#lib/client/actions.ts';
	import { toDateInput, parseDateInput, startOfTodayUtc } from '#lib/gtd/core.ts';
	import { formatDay } from '#lib/format.ts';
	import type { Project } from '#lib/gtd/projects.ts';
	import EditorCard from './EditorCard.svelte';
	import Icon from './Icon.svelte';
	import PropPopover from './PropPopover.svelte';
	import TagPicker from './TagPicker.svelte';
	import { createDirty, createEditorUi } from './editor-ui.svelte.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	const t = useT();
	const prefs = usePrefs();

	type Named = { id: number; name: string; color?: string | null };
	let {
		project: p,
		areas,
		contacts,
		tags,
		onclose,
		oncomplete,
		onreopen,
		ontrash
	}: {
		project: Project;
		areas: Named[];
		contacts: Named[];
		tags: Named[];
		onclose: () => void;
		oncomplete: () => void;
		/** Desmarcar o checkbox concluído reabre o projeto (mesma alternância do ItemEditor). */
		onreopen: () => void;
		ontrash: () => void;
	} = $props();

	let error = $state('');
	let busy = $state(false);
	const areaColor = $derived(areas.find((a) => a.id === p.areaId)?.color ?? null);

	// svelte-ignore state_referenced_locally
	let name = $state(p.name);
	// svelte-ignore state_referenced_locally
	let desiredOutcome = $state(p.desiredOutcome);
	// svelte-ignore state_referenced_locally
	let notes = $state(p.notes);
	// svelte-ignore state_referenced_locally
	let st = $state(p.state as string);
	// svelte-ignore state_referenced_locally
	let startsAt = $state(toDateInput(p.startsAt));
	// svelte-ignore state_referenced_locally
	let dueAt = $state(toDateInput(p.dueAt));
	// svelte-ignore state_referenced_locally
	let mode = $state<string>(p.executionMode);
	// Categoria de Algum dia: vincula projetos someday (mesma lista de itens, criação pelo editor).
	// svelte-ignore state_referenced_locally
	let catId = $state(p.somedayCategoryId == null ? '' : String(p.somedayCategoryId));
	const somedayCategories = $derived((page.data.somedayCategories ?? []) as { id: number; name: string }[]);
	const catSummary = $derived(somedayCategories.find((c) => String(c.id) === catId)?.name ?? '');
	const isSomeday = $derived(st === 'someday');

	async function newCategory() {
		const name = prompt(t('Nome da categoria:'))?.trim();
		if (!name) return;
		const err = await postAction('createSomedayCategory', { name });
		if (err) return void (error = err);
		const made = somedayCategories.find((c) => c.name.toLowerCase() === name.toLowerCase());
		if (made) catId = String(made.id);
	}
	// svelte-ignore state_referenced_locally
	const areaName = areas.find((a) => a.id === p.areaId)?.name;
	// svelte-ignore state_referenced_locally
	let tagText = $state(
		[...(areaName ? [`!${areaName}`] : []), ...p.tags.map((x) => `#${x}`)].join(', ') +
			(areaName || p.tags.length ? ', ' : '')
	);

	// Alterações pendentes (a partir do estado, não do DOM) e comportamento comum dos editores.
	let form = $state<HTMLFormElement>();
	const current = $derived(JSON.stringify([name, desiredOutcome, notes, st, startsAt, dueAt, mode, tagText, catId]));
	const tracker = createDirty(() => current);
	const dirty = $derived(tracker.dirty);
	const ui = createEditorUi({
		form: () => form,
		dirty: () => dirty,
		onclose: () => onclose(),
		confirmDiscard: () => confirm(t('Descartar as alterações?'))
	});

	// "Hoje" é o dia local (o app guarda datas como meia-noite UTC do dia local).
	const DAY = 86_400_000;
	const todayStr = toDateInput(startOfTodayUtc());
	const quickDay = (n: number) => toDateInput(startOfTodayUtc() + n * DAY);
	const QUICK: [string, number][] = [
		['Hoje', 0],
		['Amanhã', 1],
		['Em 1 semana', 7]
	];
	const STATES: [string, string][] = [
		['active', 'Ativo'],
		['later', 'Depois'],
		['scheduled', 'Agendado'],
		['someday', 'Algum dia']
	];
	const MODES: [string, string][] = [
		['parallel', 'Paralela'],
		['sequential', 'Sequencial']
	];
	const dayLabel = (iso: string) => (iso ? formatDay(parseDateInput(iso) as number, prefs().dateFormat) : '');
	const stateLabel = $derived.by(() => {
		const base = t(STATES.find(([v]) => v === st)?.[1] ?? st);
		return st === 'scheduled' && startsAt ? `${base} · ${dayLabel(startsAt)}` : base;
	});
	const tagSummary = $derived(
		tagText
			.split(',')
			.map((x) => x.trim())
			.filter(Boolean)
			.join(' ')
	);
	const modeName = $derived(MODES.find(([v]) => v === mode)?.[1] ?? '');
	const goals = $derived((page.data.goals ?? []) as { id: number; name: string }[]);
	const goalCurrent = $derived(((page.data.goalLinks?.projects?.[p.id] ?? []) as number[])[0]);
	const goalSummary = $derived(goals.find((g) => g.id === goalCurrent)?.name ?? '');

	function pickState(next: string) {
		st = next;
		if ((next === 'active' || next === 'later') && startsAt > todayStr) startsAt = '';
		ui.closePanel();
	}
	// Mesma regra dos itens: data futura agenda o projeto; sem data, volta a ativo.
	function setStart(value: string) {
		startsAt = value;
		if (value && value > todayStr && (st === 'active' || st === 'later')) st = 'scheduled';
		if (!value && st === 'scheduled') st = 'active';
	}
	async function pickGoal(value: string) {
		ui.closePanel();
		error = (await postAction('setGoals', { kind: 'project', targetId: p.id, goalIds: value })) ?? '';
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		const err = await postAction('updateProject', {
			id: p.id,
			name,
			desiredOutcome,
			notes,
			state: st,
			dueAt,
			startsAt,
			executionMode: mode,
			tags: tagText,
			somedayCategoryId: catId
		});
		busy = false;
		if (err) error = err;
		else onclose();
	}
</script>

<svelte:window onpointerdown={ui.onPointerDown} onclick={ui.onClick} onkeydown={ui.onKeydown} />

{#snippet main()}
	<div class="head">
		<input
			type="checkbox"
			class="check"
			checked={p.state === 'completed'}
			aria-label={t('Concluir projeto')}
			onchange={(e) => (e.currentTarget.checked ? oncomplete() : onreopen())}
		/>
		<!-- svelte-ignore a11y_autofocus -->
		<input class="titlein" bind:value={name} required autofocus aria-label={t('Nome')} />
	</div>
	<label class="outcome">
		<Icon name="goal" size={16} />
		<input bind:value={desiredOutcome} placeholder={t('Resultado desejado')} aria-label={t('Resultado desejado')} />
	</label>
	<textarea class="notes" bind:value={notes} rows="3" placeholder={t('Notas')}></textarea>
	{#if dirty}
		<div class="actions">
			<button type="submit" disabled={busy}>{t('Salvar')}</button>
			<button type="button" class="ghost" onclick={onclose}>{t('Cancelar')}</button>
		</div>
	{/if}
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
	<div class="foot">
		<button type="button" class="danger-link" onclick={ontrash}><Icon name="trash" size={14} />{t('Excluir projeto')}</button>
	</div>
{/snippet}

{#snippet side()}
	<PropPopover id="state" icon="state" label={t('Estado')} text={stateLabel} strong open={ui.panel === 'state'} ontoggle={() => ui.toggle('state')} onescape={() => ui.closePanel()}>
		<div class="pbody" role="listbox" aria-label={t('Estado')}>
			{#each STATES as [v, label] (v)}
				{#if v === 'scheduled'}
					<button type="button" role="option" class="opt" aria-selected={st === 'scheduled'} onclick={() => (ui.sub = ui.sub === 'scheduled' ? '' : 'scheduled')}>
						{t(label)}<span class="arrow" aria-hidden="true"><Icon name={ui.sub === 'scheduled' ? 'chevron-down' : 'chevron-right'} size={12} /></span>
					</button>
					{#if ui.sub === 'scheduled'}
						<div class="sub">
							<span class="sec">{t('Agendar para')}</span>
							<input
								type="date"
								value={startsAt}
								aria-label={t('Agendar para')}
								onchange={(e) => {
									setStart(e.currentTarget.value);
									if (e.currentTarget.value) st = 'scheduled';
								}}
							/>
						</div>
					{/if}
				{:else}
					<button type="button" role="option" class="opt" aria-selected={st === v} onclick={() => pickState(v)}>
						{t(label)}{#if st === v}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
				{/if}
			{/each}
		</div>
	</PropPopover>

	<PropPopover id="tags" icon="tags" label={t('Tags')} value={tagSummary} open={ui.panel === 'tags'} ontoggle={() => ui.toggle('tags')} onescape={() => ui.closePanel()}>
		<TagPicker bind:value={tagText} {areas} {contacts} {tags} allowContacts={false} />
	</PropPopover>

	{#if isSomeday || !!catId}
		<PropPopover id="category" icon="category" label={t('Categoria')} value={catSummary} extra show={ui.more || isSomeday || !!catId || ui.panel === 'category'} open={ui.panel === 'category'} ontoggle={() => ui.toggle('category')} onescape={() => ui.closePanel()}>
			<div class="pbody" role="listbox" aria-label={t('Categoria')}>
				<button type="button" role="option" class="opt" aria-selected={catId === ''} onclick={() => { catId = ''; ui.closePanel(); }}>
					{t('Sem categoria')}{#if catId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
				</button>
				{#each somedayCategories as c (c.id)}
					<button type="button" role="option" class="opt" aria-selected={catId === String(c.id)} onclick={() => { catId = String(c.id); ui.closePanel(); }}>
						{c.name}{#if catId === String(c.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
				{/each}
				<button type="button" role="option" class="opt" aria-selected="false" onclick={newCategory}><Icon name="plus" size={14} /> {t('Nova categoria…')}</button>
			</div>
		</PropPopover>
	{/if}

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

	<PropPopover id="more" label={t('Mais propriedades')} text="···" narrowOnly open={ui.more} ontoggle={() => (ui.more = !ui.more)} />

	<PropPopover id="start" icon="start" label={t('Início')} value={dayLabel(startsAt)} extra show={ui.more || !!startsAt || ui.panel === 'start'} open={ui.panel === 'start'} ontoggle={() => ui.toggle('start')} onescape={() => ui.closePanel()}>
		<div class="pbody pad">
			<div class="quick">
				{#each QUICK as [label, n] (n)}
					<button type="button" class="chip-btn" onclick={() => { setStart(quickDay(n)); ui.closePanel(); }}>{t(label)}</button>
				{/each}
			</div>
			<input type="date" data-autofocus value={startsAt} aria-label={t('Data de início')} onchange={(e) => setStart(e.currentTarget.value)} />
			{#if startsAt}<button type="button" class="opt danger" onclick={() => { setStart(''); ui.closePanel(); }}>{t('Remover data')}</button>{/if}
		</div>
	</PropPopover>

	<PropPopover id="mode" icon="sequence" label={t('Execução')} value={mode ? t(modeName) : ''} extra show={ui.more || mode === 'sequential' || ui.panel === 'mode'} open={ui.panel === 'mode'} ontoggle={() => ui.toggle('mode')} onescape={() => ui.closePanel()}>
		<div class="pbody" role="listbox" aria-label={t('Execução')}>
			{#each MODES as [v, label] (v)}
				<button type="button" role="option" class="opt" aria-selected={mode === v} onclick={() => { mode = v; ui.closePanel(); }}>
					{t(label)}{#if mode === v}<span class="chk" aria-hidden="true">✓</span>{/if}
				</button>
			{/each}
		</div>
	</PropPopover>

	<PropPopover id="goal" icon="goal" label={t('Objetivo')} value={goalSummary} extra show={ui.more || !!goalSummary || ui.panel === 'goal'} open={ui.panel === 'goal'} ontoggle={() => ui.toggle('goal')} onescape={() => ui.closePanel()}>
		<div class="pbody" role="listbox" aria-label={t('Objetivo')}>
			<button type="button" role="option" class="opt" aria-selected={goalCurrent == null} onclick={() => pickGoal('')}>
				{t('Nenhum')}{#if goalCurrent == null}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
			{#each goals as g (g.id)}
				<button type="button" role="option" class="opt" aria-selected={goalCurrent === g.id} onclick={() => pickGoal(String(g.id))}>
					{g.name}{#if goalCurrent === g.id}<span class="chk" aria-hidden="true">✓</span>{/if}
				</button>
			{/each}
		</div>
	</PropPopover>
{/snippet}

<EditorCard bind:form {areaColor} onsubmit={submit} onclose={ui.closeClicked} {main} {side} />

<style>
	.check {
		flex: none;
		margin: 0;
		cursor: pointer;
	}
	.outcome {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--muted);
	}
	.outcome input {
		flex: 1;
		min-width: 0;
		background: transparent;
		border: 0;
		border-radius: 0;
		padding: 0.15rem 0;
		font-size: 0.95rem;
	}
	.outcome input:focus {
		outline: none;
		box-shadow: 0 1px 0 var(--border);
	}
	.foot {
		margin-top: 0.4rem;
	}
	.danger-link {
		all: unset;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		cursor: pointer;
		font-size: 0.8rem;
		color: var(--muted);
		padding: 0.2rem 0.4rem;
		margin-left: -0.4rem;
		border-radius: 0.3rem;
	}
	.danger-link:hover,
	.danger-link:focus-visible {
		color: var(--danger);
		background: color-mix(in srgb, var(--danger) 10%, transparent);
	}
	.danger-link:focus-visible {
		outline: 2px solid var(--danger);
	}
</style>
