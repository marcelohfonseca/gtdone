<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemEditor from '#lib/components/ItemEditor.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { dayFormatHint, dayTextToIso, dueInfo, minutesLabel } from '#lib/format.ts';
	import { LIST_META, somedayClearNotice } from '#lib/gtd/core.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	const prefs = usePrefs();

	let idx = $state(0);
	let error = $state('');
	let editorOpen = $state(false);
	let projectPick = $state(false);
	// Total capturado uma vez: a barra de progresso usa a fila inicial.
	let baseline = $state(-1);
	$effect(() => {
		if (baseline < 0) baseline = data.items.length;
	});

	const remaining = $derived(data.items.length);
	const done = $derived(baseline > 0 ? Math.max(0, Math.min(baseline - remaining, baseline)) : 0);
	const pct = $derived(baseline > 0 ? Math.round((done / baseline) * 100) : 100);
	const current = $derived(data.items[Math.min(idx, Math.max(0, data.items.length - 1))] ?? null);
	const currentArea = $derived(data.areas.find((a) => a.id === current?.displayAreaId) ?? null);
	const currentDue = $derived(
		current?.dueAt == null
			? null
			: dueInfo(current.dueAt, data.today, { format: prefs().dateFormat, lang: prefs().lang })
	);

	const LEGEND: [string, string][] = [
		['N', 'Próxima'],
		['L', 'Depois'],
		['W', 'Aguardando com…'],
		['A', 'Agendar…'],
		['S', 'Algum dia'],
		['R', 'Referência'],
		['P', 'Projeto…'],
		['X', 'Lixeira'],
		['E', 'Editar'],
		['Enter', 'Pular']
	];

	async function act(fn: () => Promise<string | null>) {
		error = (await fn()) ?? '';
	}

	async function toWaiting(id: number) {
		const name = prompt(t('Aguardando com (nome da pessoa):'))?.trim();
		if (!name) return;
		let contact = data.contacts.find((c) => c.name.toLowerCase() === name.toLowerCase());
		if (!contact) {
			const err = await postAction('create', { name }, '/manage/contacts');
			if (err) return void (error = err);
			contact = data.contacts.find((c) => c.name.toLowerCase() === name.toLowerCase());
		}
		if (!contact) return;
		await act(() => postAction('edit', { id, state: 'waiting', contactId: contact!.id }));
	}

	function toSchedule(id: number) {
		const text = prompt(t('Data de início ({hint}):', { hint: dayFormatHint(prefs().dateFormat, prefs().lang) }));
		if (!text) return;
		const iso = dayTextToIso(text, prefs().dateFormat);
		if (!iso) {
			error = 'data inválida';
			return;
		}
		void act(() => postAction('move', { id, state: 'scheduled', startsAt: iso }));
	}

	// Algum dia é sem compromisso atual: confirma o zeramento de datas/repetição.
	function toSomeday(id: number) {
		const notice = somedayClearNotice(
			current?.dueAt ?? null,
			current?.startsAt ?? null,
			current?.recurrence ?? null
		);
		if (notice && !confirm(t(notice))) return;
		void act(() => postAction('move', { id, state: 'someday' }));
	}

	function toProject(id: number, projectId: string) {
		projectPick = false;
		if (!projectId) return;
		void act(() => postAction('edit', { id, projectId }));
	}

	function onKey(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const el = e.target as HTMLElement;
		if (el.closest('input, textarea, select, dialog, [contenteditable]')) return;
		if (editorOpen || projectPick || !current) return;
		const key = e.key.toLowerCase();
		const id = current.id;
		// Atalhos deste modo: consumidos aqui (captura, antes do layout).
		// Letras de criação que não usamos também ficam retidas para não abrir diálogos.
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			e.stopPropagation();
			idx = Math.min(idx + 1, data.items.length - 1);
			return;
		}
		if (key === 'n') void act(() => postAction('move', { id, state: 'next' }));
		else if (key === 'l') void act(() => postAction('move', { id, state: 'later' }));
		else if (key === 's') toSomeday(id);
		else if (key === 'x') void act(() => postAction('trash', { id }));
		else if (key === 'w') void toWaiting(id);
		else if (key === 'a') toSchedule(id);
		else if (key === 'p') {
			projectPick = true;
		} else if (key === 'r') {
			void act(async () => {
				const err = await postAction('kind', { id, kind: 'reference' });
				return err ?? (await postAction('move', { id, state: 'someday' }));
			});
		} else if (key === 'e') {
			editorOpen = true;
		} else {
			// letras que abririam diálogos de criação no layout ficam retidas
			if ('ialwsyfpgt'.includes(key) && key.length === 1) e.stopPropagation();
			return;
		}
		e.preventDefault();
		e.stopPropagation();
	}

	// Fase de captura no window: decide antes do handler de atalhos do layout.
	$effect(() => {
		const h = (e: KeyboardEvent) => onKey(e);
		window.addEventListener('keydown', h, true);
		return () => window.removeEventListener('keydown', h, true);
	});
</script>

<svelte:head><title>{t('Processar a Entrada')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="inbox" size={24} />{t('Processar a Entrada')}</h1>

{#if remaining === 0}
	<div class="empty">
		<Icon name="check" size={28} />
		<p>{t('Entrada esvaziada.')}</p>
		<a class="btn" href="/inbox">{t('← Voltar para a Entrada')}</a>
	</div>
{:else if editorOpen && current}
	<ItemEditor
		item={current}
		projects={data.projects}
		areas={data.areas}
		contacts={data.contacts}
		tags={data.tags}
		onclose={() => (editorOpen = false)}
	/>
{:else if current}
	<p class="progress-line">
		{t('Restam {n}', { n: remaining })}
		<progress max={baseline} value={done} aria-label={t('Progresso')}></progress>
		<span class="muted small">{pct}%</span>
	</p>

	<article class="item-card">
		<h2>{current.title}</h2>
		{#if current.notes}<p class="notes">{current.notes}</p>{/if}
		<div class="chips">
			{#if currentArea}<span class="chip">!{currentArea.name}</span>{/if}
			{#each current.tags as tg (tg)}<span class="chip">#{tg}</span>{/each}
			{#if current.contactName}<span class="chip">@{current.contactName}</span>{/if}
			{#if current.minutes}<span class="chip" class:two={current.minutes <= 2}>{minutesLabel(current.minutes, prefs().lang)}</span>{/if}
			{#if currentDue}<span class="chip" class:late={currentDue.late}>{currentDue.text}</span>{/if}
		</div>
		{#if projectPick}
			<div class="pick">
				<select aria-label={t('Projeto')} onchange={(e) => toProject(current.id, e.currentTarget.value)}>
					<option value="">{t('Escolha o projeto…')}</option>
					{#each data.projects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
				</select>
				<button type="button" class="ghost" onclick={() => (projectPick = false)}>{t('Cancelar')}</button>
			</div>
		{/if}
		{#if error}<p class="error">{t.msg(error)}</p>{/if}
	</article>

	<div class="legend" aria-label={t('Atalhos')}>
		{#each LEGEND as [k, label] (k)}
			<span><kbd>{k}</kbd> {t(label)}</span>
		{/each}
	</div>
{/if}

<style>
	.progress-line {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin: 0.75rem 0 1rem;
	}
	progress {
		flex: 1;
		max-width: 24rem;
		height: 0.55rem;
		accent-color: var(--accent);
	}
	.item-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 1rem 1.1rem;
		max-width: 40rem;
	}
	.item-card h2 {
		margin: 0 0 0.35rem;
		font-size: 1.15rem;
	}
	.notes {
		margin: 0 0 0.5rem;
		color: var(--muted);
		font-size: 0.92rem;
		white-space: pre-wrap;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.chip {
		font-size: 0.8rem;
		padding: 0.15rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.chip.two {
		color: var(--accent);
		font-weight: 600;
	}
	.chip.late {
		color: var(--danger);
	}
	.pick {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		margin-top: 0.75rem;
	}
	.error {
		color: var(--danger);
		font-size: 0.9rem;
		margin: 0.5rem 0 0;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.1rem;
		margin-top: 1rem;
		color: var(--muted);
		font-size: 0.85rem;
		max-width: 40rem;
	}
	kbd {
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 0.3rem;
		padding: 0.05rem 0.35rem;
		font-family: inherit;
		font-size: 0.8rem;
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		padding: 3rem 1rem;
		color: var(--muted);
		text-align: center;
	}
	.btn {
		padding: 0.45rem 0.9rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		text-decoration: none;
		color: var(--text);
	}
	.muted {
		color: var(--muted);
	}
	.small {
		font-size: 0.8rem;
	}
</style>
