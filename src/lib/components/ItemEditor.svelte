<script lang="ts">
	import { tick, untrack, type ComponentProps } from 'svelte';
	import { page } from '$app/state';
	import { postAction } from '#lib/client/actions.ts';
	import { toDateInput, parseDateInput, parseRecurrence, serializeRecurrence, LIST_META, STATE_LISTS, type RecurrenceUnit } from '#lib/gtd/core.ts';
	import { TIME_OPTIONS, extractLinks, formatDay, minutesLabel, recurrenceLabel } from '#lib/format.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import TagInput from './TagInput.svelte';
	import GoalPicker from './GoalPicker.svelte';
	import PropIcon from './PropIcon.svelte';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	const t = useT();
	const prefs = usePrefs();

	type Named = { id: number; name: string; color?: string | null };
	type IconName = ComponentProps<typeof PropIcon>['name'];
	type Panel = '' | 'state' | 'tags' | 'time' | 'energy' | 'due' | 'start' | 'repeat' | 'project' | 'goal';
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
	const links = $derived(extractLinks(item.notes));
	let busy = $state(false);
	const readOnly = $derived(item.state === 'trash' || item.state === 'completed');
	const areaColor = $derived(areas.find((a) => a.id === item.displayAreaId)?.color ?? null);

	// svelte-ignore state_referenced_locally
	let title = $state(item.title);
	// svelte-ignore state_referenced_locally
	let notes = $state(item.notes);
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

	// Estado/reagendamento: o servidor resolve o estado final via resolveState a partir destes valores.
	// svelte-ignore state_referenced_locally
	let st = $state(item.state as string);
	// svelte-ignore state_referenced_locally
	let startsAt = $state(toDateInput(item.startsAt));
	// svelte-ignore state_referenced_locally
	let contactId = $state(item.contactId == null ? '' : String(item.contactId));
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

	let panel = $state<Panel>('');
	let sub = $state<'' | 'waiting' | 'scheduled'>('');
	// Só no layout estreito: propriedades secundárias ficam atrás do "···" (as preenchidas aparecem sempre).
	let more = $state(false);
	function toggle(key: Panel) {
		panel = panel === key ? '' : key;
		sub = '';
	}

	// Alterações pendentes: calculadas a partir do estado (não do DOM). Sem alterações, Esc ou clique
	// fora fecham o editor; com alterações, aparecem Salvar/Cancelar e o fechamento exige confirmação.
	const current = $derived(
		JSON.stringify([title, notes, minutes, energy, dueAt, projectId, st, startsAt, contactId, tagText, recValue])
	);
	let baseline = $state<string | null>(null);
	$effect(() => {
		baseline = untrack(() => current);
	});
	const dirty = $derived(baseline !== null && current !== baseline);

	let form = $state<HTMLFormElement>();
	function tryClose() {
		if (!dirty) onclose();
	}
	function closeClicked() {
		if (!dirty || confirm(t('Descartar as alterações?'))) onclose();
	}
	// O clique que ABRE o editor borbulha até o window após o mount síncrono do Svelte 5;
	// só fecha por clique externo quando o pointerdown também ocorreu fora do form (o
	// pointerdown de abertura acontece antes do mount) e é um clique real (detail > 0).
	let outsideArmed = false;
	function onWindowPointerDown(e: PointerEvent) {
		outsideArmed = form != null && !form.contains(e.target as Node);
	}
	function onWindowClick(e: MouseEvent) {
		const armed = outsideArmed && e.detail > 0;
		outsideArmed = false;
		if (armed && form && !form.contains(e.target as Node)) tryClose();
	}
	function onWindowKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && dirty && !readOnly && form?.contains(e.target as Node)) {
			e.preventDefault();
			form.requestSubmit();
			return;
		}
		if (e.key !== 'Escape') return;
		if (panel) {
			panel = '';
			return;
		}
		tryClose();
	}

	// Atalho "t" (layout): abre o painel de tags e foca o campo.
	$effect(() => {
		const focusTags = async () => {
			if (readOnly) return;
			panel = 'tags';
			await tick();
			form?.querySelector<HTMLInputElement>('.tagpanel input:not([type="hidden"])')?.focus();
		};
		window.addEventListener('gtdone:focus-tags', focusTags);
		return () => window.removeEventListener('gtdone:focus-tags', focusTags);
	});

	const todayStr = new Date().toISOString().slice(0, 10);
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
	const timeSummary = $derived(minutes ? minutesLabel(Number(minutes), prefs().lang) : '');
	const energySummary = $derived(
		energy === 'low' ? t('Baixa') : energy === 'medium' ? t('Média') : energy === 'high' ? t('Alta') : ''
	);
	const projectSummary = $derived(projects.find((p) => String(p.id) === projectId)?.name ?? '');
	const goalSummary = $derived.by(() => {
		const ids = (page.data.goalLinks?.items?.[item.id] ?? []) as number[];
		const goals = (page.data.goals ?? []) as { id: number; name: string }[];
		return goals.find((g) => g.id === ids[0])?.name ?? '';
	});

	function pickState(next: string) {
		st = next;
		if (next !== 'waiting') {
			contactId = '';
			setContactToken();
		}
		if ((next === 'next' || next === 'later') && startsAt > todayStr) startsAt = '';
		panel = '';
		sub = '';
	}
	function pickContact(id: string) {
		st = 'waiting';
		contactId = id;
		setContactToken(contacts.find((c) => String(c.id) === id)?.name);
		panel = '';
		sub = '';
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
			starred: item.starred ? '1' : '0'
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

<svelte:window onpointerdown={onWindowPointerDown} onclick={onWindowClick} onkeydown={onWindowKeydown} />

{#snippet prop(key: Panel, icon: IconName, label: string, value: string, extra: boolean)}
	<button
		type="button"
		class="prop"
		class:extra
		class:show={more || !!value || panel === key}
		class:set={!!value}
		class:open={panel === key}
		title={label}
		aria-expanded={panel === key}
		disabled={readOnly}
		onclick={() => toggle(key)}
	>
		<PropIcon name={icon} />
		<span class="lbl">{label}</span>
		{#if value}<span class="val" title={value}>{value}</span>{/if}
	</button>
{/snippet}

<form class="editor" bind:this={form} onsubmit={submit} style:--area={areaColor}>
	<button type="button" class="iconbtn" aria-label={t('Fechar')} onclick={closeClicked}><PropIcon name="close" /></button>
	<div class="cols">
		<div class="main">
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
					<span title={t('Referência')}>📎</span>
				{/if}
				{#if !readOnly}
					<button
						type="button"
						class="fav"
						class:on={item.starred}
						aria-label={item.starred ? t('Remover do Foco') : t('Adicionar ao Foco')}
						onclick={() => step('star', { id: item.id, starred: item.starred ? 0 : 1 })}>★</button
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
							<button type="button" class="x" aria-label={t('Remover passo')} onclick={() => step('checkRemove', { id: c.id })}>×</button>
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
		</div>

		<div class="side">
			<button type="button" class="prop state open-state" class:open={panel === 'state'} aria-haspopup="true" aria-expanded={panel === 'state'} disabled={readOnly} onclick={() => toggle('state')}>
				<PropIcon name="state" />
				<span class="lbl">{stateLabel}</span>
			</button>
			{#if panel === 'state'}
				<div class="panel">
					{#each MENU_STATES as l (l)}
						<button type="button" class="opt" class:cur={st === l} onclick={() => pickState(l)}>
							<span class="chk">{st === l ? '✓' : ''}</span>{t(LIST_META[l].label)}
						</button>
					{/each}
					<button type="button" class="opt" class:cur={st === 'waiting'} onclick={() => (sub = sub === 'waiting' ? '' : 'waiting')}>
						<span class="chk">{st === 'waiting' ? '✓' : ''}</span>{t(LIST_META.waiting.label)} <span class="arrow">{sub === 'waiting' ? '▾' : '▸'}</span>
					</button>
					{#if sub === 'waiting'}
						<div class="subpanel">
							<span class="cap">{t('Aguardando com')}</span>
							{#each contacts as c (c.id)}
								<button type="button" class="opt" class:cur={contactId === String(c.id)} onclick={() => pickContact(String(c.id))}>{c.name}</button>
							{/each}
							<button type="button" class="opt" onclick={newContact}>{t('Novo contato…')}</button>
						</div>
					{/if}
					<button type="button" class="opt" class:cur={st === 'scheduled'} onclick={() => (sub = sub === 'scheduled' ? '' : 'scheduled')}>
						<span class="chk">{st === 'scheduled' ? '✓' : ''}</span>{t(LIST_META.scheduled.label)} <span class="arrow">{sub === 'scheduled' ? '▾' : '▸'}</span>
					</button>
					{#if sub === 'scheduled'}
						<div class="subpanel">
							<span class="cap">{t('Agendar para')}</span>
							<input type="date" value={startsAt} onchange={(e) => { setStart(e.currentTarget.value); if (e.currentTarget.value) { st = 'scheduled'; contactId = ''; } }} />
						</div>
					{/if}
				</div>
			{/if}

			{@render prop('tags', 'tags', t('Tags'), tagSummary, false)}
			{#if panel === 'tags'}
				<div class="panel tagpanel">
					<TagInput bind:value={tagText} {areas} {contacts} {tags} removableBadges disabled={readOnly} placeholder={t('Tags (áreas, contatos, contextos) separadas por vírgula')} />
				</div>
			{/if}

			{@render prop('time', 'time', t('Tempo'), timeSummary, false)}
			{#if panel === 'time'}
				<div class="panel">
					<select bind:value={minutes} aria-label={t('Tempo')} onchange={() => (panel = '')}>
						<option value="">—</option>
						{#if item.minutes != null && !TIME_OPTIONS.some((o) => o.value === item.minutes)}
							<option value={String(item.minutes)}>{minutesLabel(item.minutes, prefs().lang)}</option>
						{/if}
						{#each TIME_OPTIONS as o (o.value)}
							<option value={String(o.value)}>{o.label}</option>
						{/each}
					</select>
				</div>
			{/if}

			{@render prop('energy', 'energy', t('Energia'), energySummary, false)}
			{#if panel === 'energy'}
				<div class="panel">
					<select bind:value={energy} aria-label={t('Energia')} onchange={() => (panel = '')}>
						<option value="">—</option>
						<option value="low">{t('Baixa')}</option>
						<option value="medium">{t('Média')}</option>
						<option value="high">{t('Alta')}</option>
					</select>
				</div>
			{/if}

			{@render prop('due', 'due', t('Prazo'), dayLabel(dueAt), false)}
			{#if panel === 'due'}
				<div class="panel">
					<input type="date" bind:value={dueAt} aria-label={t('Prazo')} />
					{#if dueAt}<button type="button" class="ghost small" onclick={() => (dueAt = '')}>{t('Remover data')}</button>{/if}
				</div>
			{/if}

			<button type="button" class="prop morebtn" class:open={more} aria-expanded={more} aria-label={t('Mais propriedades')} title={t('Mais propriedades')} onclick={() => (more = !more)}>···</button>

			{@render prop('start', 'start', t('Início'), dayLabel(startsAt), true)}
			{#if panel === 'start'}
				<div class="panel">
					<input type="date" value={startsAt} aria-label={t('Data de início')} onchange={(e) => setStart(e.currentTarget.value)} />
					{#if startsAt}<button type="button" class="ghost small" onclick={() => setStart('')}>{t('Remover data')}</button>{/if}
				</div>
			{/if}

			{@render prop('repeat', 'repeat', t('Repetir'), recValue ? recurrenceLabel(recValue, prefs().lang, prefs().dateFormat) : '', true)}
			{#if panel === 'repeat'}
				<div class="panel">
					<div class="line">
						<select bind:value={recUnit} aria-label={t('Repetir')}>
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
			{/if}

			{@render prop('project', 'project', t('Projeto'), projectSummary, true)}
			{#if panel === 'project'}
				<div class="panel">
					<select bind:value={projectId} aria-label={t('Projeto')} onchange={() => (panel = '')}>
						<option value="">{t('Avulsa')}</option>
						{#each projects as p (p.id)}
							<option value={String(p.id)}>{p.name}</option>
						{/each}
					</select>
				</div>
			{/if}

			{@render prop('goal', 'goal', t('Objetivo'), goalSummary, true)}
			{#if panel === 'goal'}
				<div class="panel">
					<GoalPicker kind="item" id={item.id} disabled={readOnly} label={false} />
				</div>
			{/if}
		</div>
	</div>
</form>

<style>
	.editor {
		position: relative;
		/* Cria um contexto de empilhamento (o container query abaixo também); mantém o dropdown de tags acima das linhas seguintes. */
		z-index: 2;
		container-type: inline-size;
		margin: 0.35rem 0 0.6rem;
		background: var(--surface);
		border-radius: 0.6rem;
		box-shadow:
			inset 3px 0 0 var(--area, color-mix(in srgb, var(--muted) 45%, transparent)),
			0 1px 4px rgb(0 0 0 / 0.14);
	}
	.cols {
		display: flex;
		align-items: stretch;
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.9rem 1.1rem 1rem 1.2rem;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.check {
		flex: none;
		margin: 0;
		cursor: pointer;
	}
	.fav {
		all: unset;
		flex: none;
		cursor: pointer;
		color: var(--muted);
		font-size: 1.05rem;
		line-height: 1;
		border-radius: 0.3rem;
	}
	.fav.on {
		color: #e8b400;
	}
	.fav:focus-visible {
		outline: 2px solid var(--accent);
	}
	.titlein {
		flex: 1;
		min-width: 0;
		background: transparent;
		border: 0;
		border-radius: 0;
		padding: 0.2rem 0;
		font-size: 1.1rem;
		font-weight: 600;
	}
	.titlein:focus {
		outline: none;
		box-shadow: 0 1px 0 var(--border);
	}
	.notes {
		background: transparent;
		border: 0;
		border-radius: 0.4rem;
		padding: 0.3rem 0.4rem;
		margin-left: -0.4rem;
		resize: none;
		field-sizing: content;
		min-height: 3.4rem;
		line-height: 1.55;
		font-size: 0.95rem;
	}
	.notes:focus {
		outline: none;
		background: color-mix(in srgb, var(--surface-2) 55%, transparent);
	}
	.links {
		margin: 0;
		font-size: 0.85rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.75rem;
		overflow-wrap: anywhere;
	}
	.cap {
		font-size: 0.8rem;
		color: var(--muted);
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
	.actions {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.2rem;
	}
	.error {
		color: var(--danger);
		margin: 0;
		font-size: 0.85rem;
	}

	.side {
		width: 15.5rem;
		flex: none;
		display: flex;
		flex-direction: column;
		padding: 2.4rem 0.5rem 0.8rem;
		border-left: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
	}
	.iconbtn {
		all: unset;
		position: absolute;
		top: 0.45rem;
		right: 0.5rem;
		z-index: 1;
		cursor: pointer;
		display: grid;
		place-items: center;
		padding: 0.3rem;
		border-radius: 0.4rem;
		color: var(--muted);
	}
	.iconbtn:hover,
	.iconbtn:focus-visible {
		background: var(--surface-2);
		color: var(--text);
	}
	.prop {
		all: unset;
		box-sizing: border-box;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.42rem 0.5rem;
		border-radius: 0.4rem;
		cursor: pointer;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.prop:hover:not(:disabled),
	.prop.open {
		background: var(--surface-2);
		color: var(--text);
	}
	.prop:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.prop:disabled {
		cursor: default;
		opacity: 0.7;
	}
	.prop.state {
		color: var(--text);
		font-weight: 500;
	}
	.prop.state > :global(svg),
	.prop.set > :global(svg) {
		color: var(--accent);
	}
	.lbl {
		flex: none;
	}
	.val {
		margin-left: auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text);
		font-size: 0.85rem;
	}
	.panel {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 0.2rem 0.3rem 0.5rem 1.9rem;
	}
	.panel input:not([type='checkbox']),
	.panel select {
		font-size: 0.85rem;
		padding: 0.3rem 0.45rem;
		min-width: 0;
		box-sizing: border-box;
	}
	.panel .num {
		width: 4.2rem;
	}
	.line {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.35rem;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.line.wd {
		gap: 0.25rem;
	}
	.subpanel {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding-left: 1rem;
	}
	.opt {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.28rem 0.4rem;
		border-radius: 0.3rem;
		cursor: pointer;
		font-size: 0.88rem;
		color: var(--text);
	}
	.opt:hover {
		background: var(--surface-2);
	}
	.opt:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.opt.cur {
		font-weight: 600;
	}
	.chk {
		width: 1rem;
		color: var(--accent);
	}
	.arrow {
		margin-left: auto;
		color: var(--muted);
	}
	.day {
		padding: 0.2rem 0.45rem;
		font-size: 0.8rem;
		border-radius: 0.3rem;
		border: 1px solid var(--border);
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.day.on {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.small {
		align-self: flex-start;
		font-size: 0.8rem;
	}

	.morebtn {
		display: none;
	}

	/* Cartão estreito: as propriedades descem para uma fileira abaixo das notas. */
	@container (max-width: 800px) {
		.cols {
			flex-direction: column;
		}
		.head {
			padding-right: 1.8rem;
		}
		.main {
			padding-bottom: 0.6rem;
		}
		.side {
			width: auto;
			flex-direction: row;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.15rem 0.3rem;
			padding: 0 0.9rem 0.9rem 1.1rem;
			border-left: 0;
		}
		.prop {
			width: auto;
			max-width: 14rem;
			padding: 0.3rem 0.6rem;
		}
		.prop.set .lbl {
			display: none;
		}
		.val {
			margin-left: 0;
			max-width: 11rem;
		}
		.prop.extra:not(.show) {
			display: none;
		}
		.morebtn {
			display: flex;
			letter-spacing: 0.1em;
		}
		/* Só um painel fica aberto por vez: vai para uma linha própria depois das propriedades. */
		.panel {
			order: 1;
			flex: 1 1 100%;
			padding: 0.35rem 0.4rem 0.1rem 0.4rem;
		}
	}
</style>
