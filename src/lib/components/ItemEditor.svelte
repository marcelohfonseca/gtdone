<script lang="ts">
	import { untrack } from 'svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { toDateInput, parseDateInput, parseRecurrence, serializeRecurrence, LIST_META, STATE_LISTS, type RecurrenceUnit } from '#lib/gtd/core.ts';
	import { TIME_OPTIONS, extractLinks, minutesLabel, recurrenceLabel } from '#lib/format.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import TagInput from './TagInput.svelte';
	import GoalPicker from './GoalPicker.svelte';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	const t = useT();
	const prefs = usePrefs();

	type Named = { id: number; name: string };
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
	const readOnly = $derived(item.state === 'trash' || item.state === 'completed');

	// Menu de estado/reagendamento: os valores vivem em campos ocultos enviados com o formulário.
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
	let menuOpen = $state(false);
	let sub = $state<'' | 'start' | 'repeat' | 'waiting' | 'scheduled'>('');
	let wrap = $state<HTMLElement>();

	// Fechar sem salvar: Esc ou clique fora fecham o editor quando nada foi alterado;
	// com alterações pendentes, continua exigindo Salvar/Cancelar explícitos.
	let form = $state<HTMLFormElement>();
	let baseline = '';
	function snapshot(f: HTMLFormElement): string {
		const data: Record<string, string> = {};
		new FormData(f).forEach((v, k) => (data[k] = String(v)));
		data.tags = tagText;
		data.recurrence = recValue;
		return JSON.stringify(data);
	}
	$effect(() => {
		if (!form) return;
		const f = form;
		baseline = untrack(() => snapshot(f));
	});
	function tryClose() {
		if (form && snapshot(form) === baseline) onclose();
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
		if (!form) return;
		if (!form.contains(e.target as Node)) {
			if (menuOpen) menuOpen = false;
			if (armed) tryClose();
		} else if (menuOpen && wrap && !wrap.contains(e.target as Node)) {
			menuOpen = false;
		}
	}
	function onWindowKeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		if (menuOpen) {
			menuOpen = false;
			return;
		}
		tryClose();
	}
	const todayStr = new Date().toISOString().slice(0, 10);
	const MENU_STATES = STATE_LISTS.filter((l) => l !== 'waiting' && l !== 'scheduled');
	const contactName = $derived(contacts.find((c) => String(c.id) === contactId)?.name);
	const stateLabel = $derived.by(() => {
		const base = t(LIST_META[st as keyof typeof LIST_META]?.label ?? st);
		if (st === 'waiting' && contactName) return `${base} · ${contactName}`;
		if (st === 'scheduled' && startsAt) return `${base} · ${startsAt}`;
		return base;
	});

	function pickState(next: string) {
		st = next;
		if (next !== 'waiting') {
			contactId = '';
			setContactToken();
		}
		if ((next === 'next' || next === 'later') && startsAt > todayStr) startsAt = '';
		menuOpen = false;
		sub = '';
	}
	function pickContact(id: string) {
		st = 'waiting';
		contactId = id;
		setContactToken(contacts.find((c) => String(c.id) === id)?.name);
		menuOpen = false;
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
		const fd = new FormData(e.currentTarget as HTMLFormElement);
		const data: Record<string, string> = { id: String(item.id) };
		fd.forEach((v, k) => (data[k] = String(v)));
		data.starred = item.starred ? '1' : '0';
		data.recurrence = recValue;
		const err = await postAction('edit', data);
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

<form class="editor" bind:this={form} onsubmit={submit}>
	<div class="cols">
	<div class="main">
	<input name="title" value={item.title} required aria-label={t('Título')} disabled={readOnly} />
	<TagInput bind:value={tagText} {areas} {contacts} {tags} removableBadges disabled={readOnly} placeholder={t('Tags (áreas, contatos, contextos) separadas por vírgula')} />
	<textarea name="notes" rows="6" placeholder={t('Notas')} disabled={readOnly}>{item.notes}</textarea>
	{#if links.length}
		<p class="links">
			{t('Links:')}
			{#each links as url (url)}
				<a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
			{/each}
		</p>
	{/if}
	<div class="checklist">
		<span class="cap">{t('Checklist')}</span>
		{#each item.checklist as c (c.id)}
			<div class="step">
				<input
					type="checkbox"
					checked={c.done}
					aria-label={c.title}
					onchange={(e) => step('checkToggle', { id: c.id, done: e.currentTarget.checked ? 1 : 0 })}
				/>
				<span class:done={c.done}>{c.title}</span>
				<button type="button" class="ghost" aria-label={t('Remover passo')} onclick={() => step('checkRemove', { id: c.id })}>×</button>
			</div>
		{/each}
		{#if !readOnly}
			<input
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
	<div class="actions">
		{#if !readOnly}<button type="submit" disabled={busy}>{t('Salvar')}</button>{/if}
		<button type="button" class="ghost" onclick={onclose}>{t('Cancelar')}</button>
	</div>
	{#if error}<p class="error">{t.msg(error)}</p>{/if}
	</div>
	<div class="grid side">
		<label>
			{t('Tempo')}
			<select name="minutes" disabled={readOnly}>
				<option value="">—</option>
				{#if item.minutes != null && !TIME_OPTIONS.some((o) => o.value === item.minutes)}
					<option value={item.minutes} selected>{minutesLabel(item.minutes, prefs().lang)}</option>
				{/if}
				{#each TIME_OPTIONS as o (o.value)}
					<option value={o.value} selected={item.minutes === o.value}>{o.label}</option>
				{/each}
			</select>
		</label>
		<label>
			{t('Energia')}
			<select name="energy" disabled={readOnly}>
				<option value="">—</option>
				<option value="low" selected={item.energy === 'low'}>{t('Baixa')}</option>
				<option value="medium" selected={item.energy === 'medium'}>{t('Média')}</option>
				<option value="high" selected={item.energy === 'high'}>{t('Alta')}</option>
			</select>
		</label>
		<label>
			{t('Prazo')}
			<input type="date" name="dueAt" value={toDateInput(item.dueAt)} disabled={readOnly} />
		</label>
		<div class="statebox" bind:this={wrap}>
			<span class="cap">{t('Estado')}</span>
			<button type="button" class="trigger" disabled={readOnly} aria-haspopup="menu" aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
				<span>{stateLabel}</span><span aria-hidden="true">▾</span>
			</button>
			{#if recValue}<span class="cap">🔁 {recurrenceLabel(recValue, prefs().lang)}</span>{/if}
			<input type="hidden" name="state" value={st} />
			<input type="hidden" name="startsAt" value={startsAt} />
			<input type="hidden" name="contactId" value={contactId} />
			{#if menuOpen}
				<div class="menu" role="menu">
					<div class="mhead">{t('Reagendar')}</div>
					<button type="button" role="menuitem" onclick={() => (sub = sub === 'start' ? '' : 'start')}>{t('Data de início…')}</button>
					{#if sub === 'start'}
						<div class="inline">
							<input type="date" value={startsAt} onchange={(e) => setStart(e.currentTarget.value)} />
							{#if startsAt}<button type="button" class="ghost" onclick={() => setStart('')}>{t('Remover data')}</button>{/if}
						</div>
					{/if}
					<button type="button" role="menuitem" onclick={() => (sub = sub === 'repeat' ? '' : 'repeat')}>{t('Repetir…')}</button>
					{#if sub === 'repeat'}
						<div class="inline">
							<select bind:value={recUnit}>
								<option value="">{t('Não repetir')}</option>
								<option value="daily">{t('Dias')}</option>
								<option value="weekly">{t('Semanas')}</option>
								<option value="monthly">{t('Meses')}</option>
								<option value="yearly">{t('Anos')}</option>
							</select>
							{#if recUnit}<input type="number" min="1" max="365" bind:value={recEvery} aria-label={t('A cada')} />{/if}
						</div>
						{#if recUnit === 'weekly'}
							<div class="inline wd">
								{#each WEEKDAY_LABELS as label, d (d)}
									<button type="button" class="day" class:on={recDays.includes(d)} aria-pressed={recDays.includes(d)} onclick={() => toggleDay(d)}>{t(label)}</button>
								{/each}
							</div>
						{/if}
						{#if recUnit}
							<label class="inline"><input type="checkbox" bind:checked={recAfter} /> {t('Contar a partir da conclusão')}</label>
							<label class="inline">{t('Terminar em')} <input type="date" bind:value={recUntil} /></label>
							<label class="inline">{t('Repetir mais')} <input type="number" min="0" max="1000" bind:value={recCount} placeholder="∞" /> {t('vez(es)')}</label>
						{/if}
					{/if}
					<div class="mhead">{t('Estado')}</div>
					{#each MENU_STATES as l (l)}
						<button type="button" role="menuitem" class:cur={st === l} onclick={() => pickState(l)}>
							<span class="chk">{st === l ? '✓' : ''}</span>{t(LIST_META[l].label)}
						</button>
					{/each}
					<button type="button" role="menuitem" class:cur={st === 'waiting'} onclick={() => (sub = sub === 'waiting' ? '' : 'waiting')}>
						<span class="chk">{st === 'waiting' ? '✓' : ''}</span>{t(LIST_META.waiting.label)} <span class="arrow">{sub === 'waiting' ? '▾' : '▸'}</span>
					</button>
					{#if sub === 'waiting'}
						<div class="inline col">
							<span class="cap">{t('Aguardando com')}</span>
							{#each contacts as c (c.id)}
								<button type="button" role="menuitem" class:cur={contactId === String(c.id)} onclick={() => pickContact(String(c.id))}>{c.name}</button>
							{/each}
							<button type="button" role="menuitem" onclick={newContact}>{t('Novo contato…')}</button>
						</div>
					{/if}
					<button type="button" role="menuitem" class:cur={st === 'scheduled'} onclick={() => (sub = sub === 'scheduled' ? '' : 'scheduled')}>
						<span class="chk">{st === 'scheduled' ? '✓' : ''}</span>{t(LIST_META.scheduled.label)} <span class="arrow">{sub === 'scheduled' ? '▾' : '▸'}</span>
					</button>
					{#if sub === 'scheduled'}
						<div class="inline col">
							<span class="cap">{t('Agendar para')}</span>
							<input type="date" value={startsAt} onchange={(e) => { setStart(e.currentTarget.value); if (e.currentTarget.value) { st = 'scheduled'; contactId = ''; } }} />
						</div>
					{/if}
				</div>
			{/if}
		</div>
		<label>
			{t('Projeto')}
			<select name="projectId" disabled={readOnly}>
				<option value="">{t('Avulsa')}</option>
				{#each projects as p (p.id)}
					<option value={p.id} selected={item.projectId === p.id}>{p.name}</option>
				{/each}
			</select>
		</label>
		<GoalPicker kind="item" id={item.id} disabled={readOnly} />
	</div>
	</div>
</form>

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem;
		background: var(--surface-2);
		border-radius: 0.5rem;
		margin: 0.25rem 0 0.5rem;
	}
	.cols {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.grid.side {
		width: 13rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	@media (max-width: 700px) {
		.cols {
			flex-direction: column;
		}
		.grid.side {
			width: 100%;
		}
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.statebox {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.trigger {
		background: var(--bg);
		color: var(--text);
		border: 1px solid var(--border);
		font: inherit;
		font-size: 0.95rem;
		padding: 0.45rem 0.6rem;
		border-radius: 6px;
		cursor: pointer;
		display: flex;
		justify-content: space-between;
		align-items: center;
		text-align: left;
	}
	.menu {
		position: absolute;
		top: 100%;
		right: 0;
		z-index: 20;
		min-width: 15rem;
		margin-top: 0.2rem;
		padding: 0.3rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 8px;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
		display: flex;
		flex-direction: column;
	}
	.menu button[role='menuitem'] {
		all: unset;
		cursor: pointer;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.3rem 0.5rem;
		font-size: 0.9rem;
		color: var(--text);
		border-radius: 4px;
	}
	.menu button[role='menuitem']:hover {
		background: var(--surface-2);
	}
	.menu .cur {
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
	.mhead {
		padding: 0.4rem 0.6rem 0.15rem;
		font-size: 0.8rem;
		font-style: italic;
		color: var(--muted);
	}
	.inline {
		display: flex;
		gap: 0.3rem;
		padding: 0.2rem 0.5rem 0.4rem 1.2rem;
		align-items: center;
	}
	.inline.col {
		flex-direction: column;
		align-items: stretch;
		padding-left: 1.5rem;
	}
	.wd {
		flex-wrap: wrap;
	}
	.day {
		padding: 0.2rem 0.45rem;
		font-size: 0.8rem;
		border-radius: 0.3rem;
	}
	.day.on {
		background: var(--accent);
		color: #fff;
	}
	.cap {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.checklist {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.step {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.step span {
		flex: 1;
	}
	.step span.done {
		text-decoration: line-through;
		color: var(--muted);
	}
	.links {
		margin: 0;
		font-size: 0.85rem;
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.75rem;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	.error {
		color: var(--danger);
		margin: 0;
		font-size: 0.85rem;
	}
</style>
