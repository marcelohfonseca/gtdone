<script lang="ts">
	import { page } from '$app/state';
	import { postAction } from '#lib/client/actions.ts';
	import {
		toDateInput,
		parseDateInput,
		parseRecurrence,
		serializeRecurrence,
		startOfTodayUtc,
		LIST_META,
		STATE_LISTS,
		type RecurrenceUnit
	} from '#lib/gtd/core.ts';
	import { TIME_OPTIONS, extractLinks, formatDay, minutesLabel, recurrenceLabel } from '#lib/format.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import TagPicker from './TagPicker.svelte';
	import EditorCard from './EditorCard.svelte';
	import Icon from './Icon.svelte';
	import PropPopover from './PropPopover.svelte';
	import { createDirty, createEditorUi } from './editor-ui.svelte.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	const t = useT();
	const prefs = usePrefs();

	type Named = { id: number; name: string; color?: string | null };
	let {
		item,
		projects,
		areas,
		contacts,
		tags,
		onclose
	}: {
		item: Item;
		projects: Named[];
		areas: Named[];
		contacts: Named[];
		tags: Named[];
		onclose: () => void;
	} = $props();

	let error = $state('');
	let newStep = $state('');
	let busy = $state(false);
	const readOnly = $derived(item.state === 'trash' || item.state === 'completed');
	const areaColor = $derived(areas.find((a) => a.id === item.displayAreaId)?.color ?? null);

	// svelte-ignore state_referenced_locally
	let title = $state(item.title);
	// svelte-ignore state_referenced_locally
	let notes = $state(item.notes);
	// Links derivam das notas em edição (estado local), não do prop: acompanham a digitação.
	const links = $derived(extractLinks(notes));
	// svelte-ignore state_referenced_locally
	let minutes = $state(item.minutes == null ? '' : String(item.minutes));
	// svelte-ignore state_referenced_locally
	let energy = $state<string>(item.energy ?? '');
	// svelte-ignore state_referenced_locally
	let dueAt = $state(toDateInput(item.dueAt));
	// svelte-ignore state_referenced_locally
	let projectId = $state(item.projectId == null ? '' : String(item.projectId));

	// svelte-ignore state_referenced_locally
	const areaName = areas.find((a) => a.id === item.areaId)?.name;
	// svelte-ignore state_referenced_locally
	let tagText = $state(
		[
			...(areaName ? [`!${areaName}`] : []),
			...(item.contactId != null ? [`@${contacts.find((c) => c.id === item.contactId)?.name ?? ''}`] : []),
			...item.tags.map((x) => `#${x}`)
		]
			.filter((x) => x.length > 1)
			.join(', ') + (areaName || item.contactId != null || item.tags.length ? ', ' : '')
	);
	function setContactToken(name?: string) {
		const parts = tagText.split(',').map((p) => p.trim()).filter((p) => p && !p.startsWith('@'));
		if (name) parts.push(`@${name}`);
		tagText = parts.length ? parts.join(', ') + ', ' : '';
	}
	// A pessoa vem do campo de tags (o servidor usa o primeiro "@"), então é derivada dele.
	const contactId = $derived.by(() => {
		const first = tagText
			.split(',')
			.map((p) => p.trim())
			.find((p) => p.startsWith('@'))
			?.slice(1)
			.toLowerCase();
		return first ? String(contacts.find((c) => c.name.toLowerCase() === first)?.id ?? '') : '';
	});

	// Estado/reagendamento: o servidor resolve o estado final via resolveState a partir destes valores.
	// svelte-ignore state_referenced_locally
	let st = $state(item.state as string);
	// svelte-ignore state_referenced_locally
	let startsAt = $state(toDateInput(item.startsAt));
	// svelte-ignore state_referenced_locally
	const rec0 = parseRecurrence(item.recurrence);
	// svelte-ignore state_referenced_locally
	let recUnit = $state<string>(rec0?.unit ?? '');
	// svelte-ignore state_referenced_locally
	let recEvery = $state(String(rec0?.every ?? 1));
	// svelte-ignore state_referenced_locally
	let recDays = $state<number[]>(rec0?.weekdays ?? []);
	// svelte-ignore state_referenced_locally
	let recAfter = $state(rec0?.after ?? false);
	// svelte-ignore state_referenced_locally
	let recUntil = $state(toDateInput(rec0?.until ?? null));
	// svelte-ignore state_referenced_locally
	let recCount = $state(rec0?.count == null ? '' : String(rec0.count));
	const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
	function toggleDay(d: number) {
		recDays = recDays.includes(d) ? recDays.filter((x) => x !== d) : [...recDays, d].sort();
	}
	const recValue = $derived(
		recUnit
			? serializeRecurrence({
					unit: recUnit as RecurrenceUnit,
					every: Number(recEvery) || 1,
					weekdays: recUnit === 'weekly' ? recDays : undefined,
					after: recAfter || undefined,
					until: recUntil ? (parseDateInput(recUntil) ?? undefined) : undefined,
					count: recCount === '' ? undefined : Number(recCount)
				})
			: ''
	);

	let projectQuery = $state('');
	// Categoria de Algum dia e execução guardada (para quando o item virar projeto).
	// svelte-ignore state_referenced_locally
	let catId = $state(item.somedayCategoryId == null ? '' : String(item.somedayCategoryId));
	// svelte-ignore state_referenced_locally
	let execMode = $state(item.executionMode ?? '');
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

	// Alterações pendentes (a partir do estado, não do DOM) e comportamento comum dos editores
	// (um popup aberto por vez, Esc/clique fora, Ctrl+Enter) vêm de editor-ui.svelte.ts.
	let form = $state<HTMLFormElement>();
	const current = $derived(
		JSON.stringify([title, notes, minutes, energy, dueAt, projectId, st, startsAt, contactId, tagText, recValue, catId, execMode])
	);
	const tracker = createDirty(() => current);
	const dirty = $derived(tracker.dirty);
	const ui = createEditorUi({
		form: () => form,
		dirty: () => dirty,
		readOnly: () => readOnly,
		onclose: () => onclose(),
		confirmDiscard: () => confirm(t('Descartar as alterações?'))
	});
	const toggle = ui.toggle;
	const closePanel = ui.closePanel;
	const panel = $derived(ui.panel);
	const sub = $derived(ui.sub);
	const more = $derived(ui.more);

	// Atalho "e" (layout): abre o popup de tags (o campo de busca recebe o foco).
	$effect(() => {
		const openTags = () => {
			if (!readOnly) ui.panel = 'tags';
		};
		window.addEventListener('gtdone:focus-tags', openTags);
		return () => window.removeEventListener('gtdone:focus-tags', openTags);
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
	const MENU_STATES = STATE_LISTS.filter((l) => l !== 'waiting' && l !== 'scheduled');
	const dayLabel = (iso: string) => (iso ? formatDay(parseDateInput(iso) as number, prefs().dateFormat) : '');
	const contactName = $derived(contacts.find((c) => String(c.id) === contactId)?.name);
	const stateLabel = $derived.by(() => {
		const base = t(LIST_META[st as keyof typeof LIST_META]?.label ?? st);
		if (st === 'waiting' && contactName) return `${base} · ${contactName}`;
		if (st === 'scheduled' && startsAt) return `${base} · ${dayLabel(startsAt)}`;
		return base;
	});
	const tagSummary = $derived(
		tagText
			.split(',')
			.map((p) => p.trim())
			.filter(Boolean)
			.join(' ')
	);
	const timeOptions = $derived([
		...(item.minutes != null && !TIME_OPTIONS.some((o) => o.value === item.minutes) ? [{ value: item.minutes }] : []),
		...TIME_OPTIONS
	]);
	const timeSummary = $derived(minutes ? minutesLabel(Number(minutes), prefs().lang) : '');
	const ENERGIES: [string, string][] = [
		['low', 'Baixa'],
		['medium', 'Média'],
		['high', 'Alta']
	];
	const energyName = $derived(ENERGIES.find(([v]) => v === energy)?.[1]);
	const energySummary = $derived(energyName ? t(energyName) : '');
	const projectSummary = $derived(projects.find((p) => String(p.id) === projectId)?.name ?? '');
	const shownProjects = $derived(
		projects.filter((p) => p.name.toLowerCase().includes(projectQuery.trim().toLowerCase()))
	);
	const goals = $derived((page.data.goals ?? []) as { id: number; name: string }[]);
	const goalCurrent = $derived(((page.data.goalLinks?.items?.[item.id] ?? []) as number[])[0]);
	const goalSummary = $derived(goals.find((g) => g.id === goalCurrent)?.name ?? '');

	function pickState(next: string) {
		st = next;
		if (next !== 'waiting') setContactToken();
		if ((next === 'next' || next === 'later') && startsAt > todayStr) startsAt = '';
		closePanel();
	}
	function pickContact(id: string) {
		st = 'waiting';
		setContactToken(contacts.find((c) => String(c.id) === id)?.name);
		closePanel();
	}
	function setStart(value: string) {
		startsAt = value;
		if (value && value > todayStr && (st === 'next' || st === 'later')) st = 'scheduled';
		if (!value && st === 'scheduled') st = 'next';
	}
	async function newContact() {
		const name = prompt(t('Nome do contato:'))?.trim();
		if (!name) return;
		const err = await postAction('create', { name }, '/manage/contacts');
		if (err) return void (error = err);
		const made = contacts.find((c) => c.name === name);
		if (made) pickContact(String(made.id));
	}
	async function pickGoal(value: string) {
		closePanel();
		error = (await postAction('setGoals', { kind: 'item', targetId: item.id, goalIds: value })) ?? '';
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		const err = await postAction('edit', {
			id: item.id,
			title,
			notes,
			minutes,
			energy,
			dueAt,
			projectId,
			state: st,
			startsAt,
			contactId,
			tags: tagText,
			recurrence: recValue,
			starred: item.starred ? '1' : '0',
			// Sempre enviados para itens Algum dia: vazio limpa a categoria/execução.
			somedayCategoryId: catId,
			executionMode: execMode
		});
		busy = false;
		if (err) error = err;
		else onclose();
	}

	async function step(name: string, data: Record<string, string | number>) {
		error = (await postAction(name, data)) ?? '';
	}

	async function addStep() {
		if (!newStep.trim()) return;
		await step('checkAdd', { id: item.id, title: newStep });
		newStep = '';
	}
</script>

<svelte:window onpointerdown={ui.onPointerDown} onclick={ui.onClick} onkeydown={ui.onKeydown} />

{#snippet main()}
			<div class="head">
				{#if item.kind === 'task' && item.state !== 'trash'}
					<input
						type="checkbox"
						class="check"
						checked={item.state === 'completed'}
						aria-label={t('Concluir')}
						onchange={() => step(item.state === 'completed' ? 'restore' : 'complete', { id: item.id })}
					/>
				{:else if item.kind === 'reference'}
					<span class="refmark" title={t('Referência')}><Icon name="reference" size={16} /></span>
				{/if}
				{#if !readOnly}
					<button
						type="button"
						class="fav"
						class:on={item.starred}
						aria-label={item.starred ? t('Remover do Foco') : t('Adicionar ao Foco')}
						onclick={() => step('star', { id: item.id, starred: item.starred ? 0 : 1 })}><Icon name="focus" size={18} fill={item.starred} /></button
					>
				{/if}
				<input class="titlein" bind:value={title} required readonly={readOnly} aria-label={t('Título')} />
			</div>
			<textarea class="notes" bind:value={notes} rows="3" placeholder={t('Notas')} readonly={readOnly}></textarea>
			{#if links.length}
				<p class="links">
					{t('Links:')}
					{#each links as url (url)}
						<a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
					{/each}
				</p>
			{/if}
			{#if item.checklist.length || !readOnly}
				<div class="checklist">
					{#if item.checklist.length}<span class="cap">{t('Checklist')}</span>{/if}
					{#each item.checklist as c (c.id)}
						<div class="step">
							<input
								type="checkbox"
								checked={c.done}
								aria-label={c.title}
								onchange={(e) => step('checkToggle', { id: c.id, done: e.currentTarget.checked ? 1 : 0 })}
							/>
							<span class:done={c.done}>{c.title}</span>
							<button type="button" class="x" aria-label={t('Remover passo')} onclick={() => step('checkRemove', { id: c.id })}><Icon name="close" size={14} /></button>
						</div>
					{/each}
					{#if !readOnly}
						<input
							class="newstep"
							placeholder={t('Novo passo (Enter para adicionar)')}
							bind:value={newStep}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									void addStep();
								}
							}}
						/>
					{/if}
				</div>
			{/if}
			{#if dirty && !readOnly}
				<div class="actions">
					<button type="submit" disabled={busy}>{t('Salvar')}</button>
					<button type="button" class="ghost" onclick={onclose}>{t('Cancelar')}</button>
				</div>
			{/if}
			{#if error}<p class="error">{t.msg(error)}</p>{/if}
{/snippet}

{#snippet side()}
			<PropPopover id="state" icon="state" label={t('Estado')} text={stateLabel} strong disabled={readOnly} open={panel === 'state'} ontoggle={() => toggle('state')} onescape={() => closePanel()}>
				<div class="pbody" role="listbox" aria-label={t('Estado')}>
					{#each MENU_STATES as l (l)}
						<button type="button" role="option" class="opt" aria-selected={st === l} onclick={() => pickState(l)}>
							{t(LIST_META[l].label)}{#if st === l}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					{/each}
					<button type="button" role="option" class="opt" aria-selected={st === 'waiting'} onclick={() => (ui.sub = sub === 'waiting' ? '' : 'waiting')}>
						{t(LIST_META.waiting.label)}<span class="arrow" aria-hidden="true"><Icon name={sub === 'waiting' ? 'chevron-down' : 'chevron-right'} size={12} /></span>
					</button>
					{#if sub === 'waiting'}
						<div class="sub">
							<span class="sec">{t('Aguardando com')}</span>
							{#each contacts as c (c.id)}
								<button type="button" role="option" class="opt" aria-selected={contactId === String(c.id)} onclick={() => pickContact(String(c.id))}>
									<span class="dot ring" style:--c={c.color}></span>{c.name}
								</button>
							{/each}
							<button type="button" role="option" class="opt" aria-selected="false" onclick={newContact}><Icon name="plus" size={14} /> {t('Novo contato…')}</button>
						</div>
					{/if}
					<button type="button" role="option" class="opt" aria-selected={st === 'scheduled'} onclick={() => (ui.sub = sub === 'scheduled' ? '' : 'scheduled')}>
						{t(LIST_META.scheduled.label)}<span class="arrow" aria-hidden="true"><Icon name={sub === 'scheduled' ? 'chevron-down' : 'chevron-right'} size={12} /></span>
					</button>
					{#if sub === 'scheduled'}
						<div class="sub">
							<span class="sec">{t('Agendar para')}</span>
							<input
								type="date"
								value={startsAt}
								aria-label={t('Agendar para')}
								onchange={(e) => {
									setStart(e.currentTarget.value);
									if (e.currentTarget.value) {
										st = 'scheduled';
										setContactToken();
									}
								}}
							/>
						</div>
					{/if}
				</div>
			</PropPopover>

			<PropPopover id="tags" icon="tags" label={t('Tags')} value={tagSummary} disabled={readOnly} open={panel === 'tags'} ontoggle={() => toggle('tags')} onescape={() => closePanel()}>
				<TagPicker bind:value={tagText} {areas} {contacts} {tags} />
			</PropPopover>

			{#if isSomeday || !!catId}
				<PropPopover id="category" icon="category" label={t('Categoria')} value={catSummary} extra show={more || isSomeday || !!catId || panel === 'category'} disabled={readOnly} open={panel === 'category'} ontoggle={() => toggle('category')} onescape={() => closePanel()}>
				<div class="pbody" role="listbox" aria-label={t('Categoria')}>
					<button type="button" role="option" class="opt" aria-selected={catId === ''} onclick={() => { catId = ''; closePanel(); }}>
						{t('Sem categoria')}{#if catId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					{#each somedayCategories as c (c.id)}
						<button type="button" role="option" class="opt" aria-selected={catId === String(c.id)} onclick={() => { catId = String(c.id); closePanel(); }}>
							{c.name}{#if catId === String(c.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					{/each}
					<button type="button" role="option" class="opt" aria-selected="false" onclick={newCategory}><Icon name="plus" size={14} /> {t('Nova categoria…')}</button>
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!execMode}
			<PropPopover id="exec" icon="sequence" label={t('Execução')} value={execMode === 'sequential' ? t('Sequencial') : execMode === 'parallel' ? t('Paralela') : ''} extra show={more || isSomeday || !!execMode || panel === 'exec'} disabled={readOnly} open={panel === 'exec'} ontoggle={() => toggle('exec')} onescape={() => closePanel()}>
				<div class="pbody" role="listbox" aria-label={t('Execução')}>
					<small class="sec">{t('Guardado para quando o item virar projeto.')}</small>
					<button type="button" role="option" class="opt" aria-selected={execMode === ''} onclick={() => { execMode = ''; closePanel(); }}>
						{t('Sem preferência')}{#if execMode === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					<button type="button" role="option" class="opt" aria-selected={execMode === 'parallel'} onclick={() => { execMode = 'parallel'; closePanel(); }}>
						{t('Paralela')}{#if execMode === 'parallel'}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					<button type="button" role="option" class="opt" aria-selected={execMode === 'sequential'} onclick={() => { execMode = 'sequential'; closePanel(); }}>
						{t('Sequencial')}{#if execMode === 'sequential'}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!minutes}
			<PropPopover id="time" icon="time" label={t('Tempo')} value={timeSummary} disabled={readOnly} open={panel === 'time'} ontoggle={() => toggle('time')} onescape={() => closePanel()}>
				<div class="pbody" role="listbox" aria-label={t('Tempo')}>
					<button type="button" role="option" class="opt" aria-selected={minutes === ''} onclick={() => { minutes = ''; closePanel(); }}>
						{t('Sem estimativa')}{#if minutes === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					{#each timeOptions as o (o.value)}
						<button type="button" role="option" class="opt" aria-selected={minutes === String(o.value)} onclick={() => { minutes = String(o.value); closePanel(); }}>
							{minutesLabel(o.value, prefs().lang)}{#if minutes === String(o.value)}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					{/each}
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!energy}
			<PropPopover id="energy" icon="energy" label={t('Energia')} value={energySummary} disabled={readOnly} open={panel === 'energy'} ontoggle={() => toggle('energy')} onescape={() => closePanel()}>
				<div class="pbody" role="listbox" aria-label={t('Energia')}>
					<button type="button" role="option" class="opt" aria-selected={energy === ''} onclick={() => { energy = ''; closePanel(); }}>
						{t('Sem energia')}{#if energy === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					{#each ENERGIES as [v, name] (v)}
						<button type="button" role="option" class="opt" aria-selected={energy === v} onclick={() => { energy = v; closePanel(); }}>
							{t(name)}{#if energy === v}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					{/each}
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!dueAt}
			<PropPopover id="due" icon="due" label={t('Prazo')} value={dayLabel(dueAt)} disabled={readOnly} open={panel === 'due'} ontoggle={() => toggle('due')} onescape={() => closePanel()}>
				<div class="pbody pad">
					<div class="quick">
						{#each QUICK as [name, n] (n)}
							<button type="button" class="chip-btn" onclick={() => { dueAt = quickDay(n); closePanel(); }}>{t(name)}</button>
						{/each}
					</div>
					<input type="date" data-autofocus bind:value={dueAt} aria-label={t('Prazo')} />
					{#if dueAt}<button type="button" class="opt danger" onclick={() => { dueAt = ''; closePanel(); }}>{t('Remover data')}</button>{/if}
				</div>
			</PropPopover>
			{/if}

			<PropPopover id="more" icon={undefined} label={t('Mais propriedades')} text="···" narrowOnly open={more} ontoggle={() => (ui.more = !more)} />

			{#if !isSomeday || !!startsAt}
			<PropPopover id="start" icon="start" label={st === 'waiting' ? t('Acompanhar') : t('Início')} value={dayLabel(startsAt)} extra show={more || !!startsAt || panel === 'start'} disabled={readOnly} open={panel === 'start'} ontoggle={() => toggle('start')} onescape={() => closePanel()}>
				<div class="pbody pad">
					<div class="quick">
						{#each QUICK as [name, n] (n)}
							<button type="button" class="chip-btn" onclick={() => { setStart(quickDay(n)); closePanel(); }}>{t(name)}</button>
						{/each}
					</div>
					<input type="date" data-autofocus value={startsAt} aria-label={st === 'waiting' ? t('Data para acompanhar') : t('Data de início')} onchange={(e) => setStart(e.currentTarget.value)} />
					{#if startsAt}<button type="button" class="opt danger" onclick={() => { setStart(''); closePanel(); }}>{t('Remover data')}</button>{/if}
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!recValue}
			<PropPopover id="repeat" icon="repeat" label={t('Repetir')} value={recValue ? recurrenceLabel(recValue, prefs().lang, prefs().dateFormat) : ''} extra show={more || !!recValue || panel === 'repeat'} disabled={readOnly} open={panel === 'repeat'} ontoggle={() => toggle('repeat')} onescape={() => closePanel()}>
				<div class="pbody pad">
					<div class="line">
						<select bind:value={recUnit} data-autofocus aria-label={t('Repetir')}>
							<option value="">{t('Não repetir')}</option>
							<option value="daily">{t('Dias')}</option>
							<option value="weekly">{t('Semanas')}</option>
							<option value="monthly">{t('Meses')}</option>
							<option value="yearly">{t('Anos')}</option>
						</select>
						{#if recUnit}<input type="number" min="1" max="365" bind:value={recEvery} aria-label={t('A cada')} class="num" />{/if}
					</div>
					{#if recUnit === 'weekly'}
						<div class="line wd">
							{#each WEEKDAY_LABELS as label, d (d)}
								<button type="button" class="day" class:on={recDays.includes(d)} aria-pressed={recDays.includes(d)} onclick={() => toggleDay(d)}>{t(label)}</button>
							{/each}
						</div>
					{/if}
					{#if recUnit}
						<label class="line"><input type="checkbox" bind:checked={recAfter} /> {t('Contar a partir da conclusão')}</label>
						<label class="line">{t('Terminar em')} <input type="date" bind:value={recUntil} /></label>
						<label class="line">{t('Repetir mais')} <input type="number" min="0" max="1000" bind:value={recCount} placeholder="∞" class="num" /> {t('vez(es)')}</label>
					{/if}
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || !!projectId}
			<PropPopover id="project" icon="project" label={t('Projeto')} value={projectSummary} extra show={more || !!projectSummary || panel === 'project'} disabled={readOnly} open={panel === 'project'} ontoggle={() => toggle('project')} onescape={() => closePanel()}>
				{#if projects.length > 7}
					<div class="phead"><input data-autofocus bind:value={projectQuery} placeholder={t('Buscar…')} aria-label={t('Projeto')} autocomplete="off" /></div>
				{/if}
				<div class="pbody" role="listbox" aria-label={t('Projeto')}>
					<button type="button" role="option" class="opt" aria-selected={projectId === ''} onclick={() => { projectId = ''; closePanel(); }}>
						{t('Avulsa')}{#if projectId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
					</button>
					{#each shownProjects as p (p.id)}
						<button type="button" role="option" class="opt" aria-selected={projectId === String(p.id)} onclick={() => { projectId = String(p.id); closePanel(); }}>
							{p.name}{#if projectId === String(p.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					{:else}
						<p class="empty">{t('Sem resultados')}</p>
					{/each}
				</div>
			</PropPopover>
			{/if}

			{#if !isSomeday || goalCurrent != null}
			<PropPopover id="goal" icon="goal" label={t('Objetivo')} value={goalSummary} extra show={more || !!goalSummary || panel === 'goal'} disabled={readOnly} open={panel === 'goal'} ontoggle={() => toggle('goal')} onescape={() => closePanel()}>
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
			{/if}
{/snippet}

<EditorCard bind:form {areaColor} onsubmit={submit} onclose={ui.closeClicked} {main} {side} />

<style>
	.check {
		flex: none;
		margin: 0;
		cursor: pointer;
	}
	.refmark {
		display: inline-flex;
		color: var(--muted);
	}
	.fav {
		all: unset;
		display: inline-flex;
		flex: none;
		cursor: pointer;
		color: var(--muted);
		font-size: 1.05rem;
		line-height: 1;
		border-radius: 0.3rem;
	}
	.fav.on {
		color: var(--star);
	}
	.fav:focus-visible {
		outline: 2px solid var(--accent);
	}
	.links {
		margin: 0;
		font-size: 0.85rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.75rem;
		overflow-wrap: anywhere;
	}
	.checklist {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.step {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.92rem;
	}
	.step span {
		flex: 1;
	}
	.step span.done {
		text-decoration: line-through;
		color: var(--muted);
	}
	.x {
		all: unset;
		cursor: pointer;
		color: var(--muted);
		padding: 0 0.35rem;
		border-radius: 0.3rem;
	}
	.x:hover,
	.x:focus-visible {
		color: var(--text);
		background: var(--surface-2);
	}
	.newstep {
		background: transparent;
		border: 0;
		border-bottom: 1px solid transparent;
		border-radius: 0;
		padding: 0.25rem 0;
		font-size: 0.9rem;
	}
	.newstep:focus {
		outline: none;
		border-bottom-color: var(--border);
	}
</style>
