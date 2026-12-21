<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import { LIST_META, STATE_LISTS, somedayClearNotice } from '#lib/gtd/core.ts';
	import { dueInfo, extractLinks, formatDay, linkHost, minutesLabel, recurrenceLabel, startDayLabel } from '#lib/format.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';
	import { tintCss } from '#lib/hues.ts';
	import type { Item } from '#lib/gtd/items.ts';
	import type { Snippet } from 'svelte';
	import Grip from './Grip.svelte';
	import ItemEditor from './ItemEditor.svelte';

	type Named = { id: number; name: string; color?: string | null };
	let {
		item,
		today,
		projects,
		areas,
		contacts,
		tags,
		showProject = true,
		showArea = true,
		selecting = false,
		trailing,
		onmove
	}: {
		item: Item;
		today: number;
		projects: Named[];
		areas: Named[];
		contacts: Named[];
		tags: Named[];
		showProject?: boolean;
		showArea?: boolean;
		selecting?: boolean;
		// Ação extra no fim da linha (ex.: desvincular na página de um objetivo).
		trailing?: Snippet;
		onmove?: (id: number, dir: -1 | 1) => void;
	} = $props();

	const prefs = usePrefs();
	const t = useT();
	let open = $state(false);
	let menu = $state(false);
	let menuWrap: HTMLDivElement | undefined = $state();
	let error = $state('');
	const archived = $derived(item.state === 'trash' || item.state === 'completed');
	const due = $derived(
		dueInfo(item.dueAt, today, {
			format: prefs().dateFormat,
			absolute: prefs().dueDisplay === 'absolute',
			lang: prefs().lang
		})
	);
	// Em itens aguardando, a data de início é o follow-up: no dia, destaca e entra no Foco.
	const startLabel = $derived(
		(item.state !== 'scheduled' && item.state !== 'waiting') || item.startsAt == null
			? ''
			: startDayLabel(item.startsAt, today, prefs().dateFormat, prefs().lang)
	);
	const followupDue = $derived(item.state === 'waiting' && item.startsAt != null && item.startsAt <= today);
	const tagColor = (name: string) => tintCss(tags.find((x) => x.name === name)?.color) ?? null;
	const contactColor = $derived(tintCss(contacts.find((c) => c.id === item.contactId)?.color));
	const area = $derived(item.displayAreaId == null ? null : (areas.find((a) => a.id === item.displayAreaId) ?? null));
	const areaColor = $derived(tintCss(area?.color));
	const areaName = $derived(area?.name ?? null);
	const checkDone = $derived(item.checklist.filter((c) => c.done).length);

	async function run(name: string, data: Record<string, string | number> = {}) {
		menu = false;
		error = (await postAction(name, { id: item.id, ...data })) ?? '';
	}

	// Celebrar só quando a ação fecha de verdade: linha aberta + action bem-sucedida.
	async function toggleDone() {
		const was = item.state === 'completed';
		error = (await postAction(was ? 'restore' : 'complete', { id: item.id })) ?? '';
		if (!error && !was) celebrate('item');
	}

	// "Agendar…" abre o diálogo nativo do layout (DateField + picker), o mesmo do
	// arraste para Agendadas — nada de prompt(): o layout escuta o evento.
	function schedule() {
		menu = false;
		window.dispatchEvent(new CustomEvent('gtdone:schedule', { detail: { id: item.id } }));
	}

	// Algum dia é sem compromisso atual: confirma antes de zerar datas/repetição.
	function move(state: string) {
		if (state === 'someday') {
			const notice = somedayClearNotice(item.dueAt, item.startsAt, item.recurrence);
			if (notice && !confirm(t(notice))) return;
		}
		void run('move', { state });
	}
</script>

<!-- Menu "Mais ações": clique fora e Esc fecham, como os menus do cabeçalho. -->
<svelte:window
	onclick={(e) => menu && menuWrap && !menuWrap.contains(e.target as Node) && (menu = false)}
	onkeydown={(e) => e.key === 'Escape' && menu && (menu = false)}
/>

<div
	class="row"
	class:done={item.state === 'completed'}
	class:open
	style:--area={areaColor}
	data-id={item.id}
>
	<span class="handle" title={t('Arrastar para reordenar')}><Grip /></span>
	{#if item.kind === 'task' && item.state !== 'trash' && !selecting}
		<input
			type="checkbox"
			checked={item.state === 'completed'}
			aria-label={t('Concluir')}
			onchange={toggleDone}
		/>
	{:else if item.kind === 'reference'}
		<span class="badge" title={t('Referência')}><Icon name="reference" size={16} /></span>
	{/if}
	<button class="title" onclick={() => (open = !open)}>
		{#if startLabel}<span class="startdate" class:late={followupDue} title={item.state === 'waiting' ? t('Acompanhar em') : t('Data de início')}>{startLabel}</span>{/if}
		{item.title}
		{#if item.notes}<span class="muted note-ico" title={t('Tem notas')}><Icon name="edit" size={13} /></span>{/if}
	</button>
	{#each extractLinks(item.notes).slice(0, 3) as url (url)}
		<a class="muted small ico" href={url} target="_blank" rel="noopener noreferrer" title={url}><Icon name="link" size={13} />{linkHost(url)}</a>
	{/each}
	{#if item.checklist.length}
		<span class="muted small ico" title={t('Checklist')}><Icon name="checklist" size={14} />{checkDone}/{item.checklist.length}</span>
	{/if}
	{#if item.recurrence}<span class="muted small ico" title={recurrenceLabel(item.recurrence, prefs().lang, prefs().dateFormat)}><Icon name="repeat" size={14} /></span>{/if}
	{#if showProject && item.projectName}
		<a class="chip" href={`/projects/${item.projectId}`}>{item.projectName}</a>
	{/if}
	{#if showArea && areaName}<span class="chip tag" class:tinted={areaColor} style:--tint={areaColor} title={t('Área')}>!{areaName}</span>{/if}
	{#if item.contactName}<span class="chip tag" class:tinted={contactColor} style:--tint={contactColor} title={t('Pessoa')}>@{item.contactName}</span>{/if}
	{#each item.tags as tag (tag)}<span class="chip tag" class:tinted={tagColor(tag)} style:--tint={tagColor(tag)} title={t('Contexto')}>#{tag}</span>{/each}
	{#if item.minutes}<span class="muted small" class:two={item.minutes <= 2}>{minutesLabel(item.minutes, prefs().lang)}</span>{/if}
	{#if due}<span class="due" class:late={due.late}>{due.text}</span>{/if}
	<!-- Diário: quando a ação foi concluída (os cartões de projeto já mostram). -->
	{#if item.state === 'completed' && item.completedAt != null}
		<span class="doneat" title={t('Concluído em {date}', { date: formatDay(item.completedAt, prefs().dateFormat) })}>
			{formatDay(item.completedAt, prefs().dateFormat)}
		</span>
	{/if}
	<!-- Estrela é para o Foco, que só lista tarefas: referências não entram. -->
	{#if !archived && item.kind === 'task'}
		<button
			class="star"
			class:on={item.starred}
			aria-label={item.starred ? t('Remover do Foco') : t('Adicionar ao Foco')}
			onclick={() => run('star', { starred: item.starred ? 0 : 1 })}><Icon name="focus" size={17} fill={item.starred} /></button
		>
	{/if}
	<div class="menu-wrap" bind:this={menuWrap}>
		<button
			class="ghost"
			aria-label={t('Mais ações')}
			aria-haspopup="menu"
			aria-expanded={menu}
			onclick={() => (menu = !menu)}
		><Icon name="chevron-down" size={15} /></button>
		{#if menu}
			<div class="menu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
				<button role="menuitem" onclick={() => run('duplicate')}>{t('Duplicar')}</button>
				{#if archived}
					<button role="menuitem" onclick={() => run('restore')}>{t('Restaurar')}</button>
					{#if item.state === 'trash'}
						<button
							role="menuitem"
							class="danger"
							onclick={() => confirm(t('Excluir definitivamente? Isso não pode ser desfeito.')) && run('deleteForever')}
							>{t('Excluir definitivamente')}</button
						>
					{/if}
				{:else if item.kind === 'reference'}
					<!-- Referência só converte: em ação (cai na Entrada), em projeto ou em objetivo. -->
					<button role="menuitem" onclick={() => run('kind', { kind: 'task' })}>{t('Converter em ação')}</button>
					<button role="menuitem" onclick={() => run('toProject')}>{t('Transformar em projeto')}</button>
					<button role="menuitem" onclick={() => run('toGoal')}>{t('Transformar em objetivo')}</button>
					<button role="menuitem" class="danger" onclick={() => run('trash')}>{t('Excluir')}</button>
				{:else}
					{#each STATE_LISTS.filter((s) => s !== 'scheduled' && s !== item.state) as s (s)}
						<button role="menuitem" onclick={() => move(s)}>
							{t('Mover para {list}', { list: t(LIST_META[s].label) })}
						</button>
					{/each}
					<button role="menuitem" onclick={schedule}>{t('Agendar…')}</button>
					<button role="menuitem" onclick={() => run('kind', { kind: item.kind === 'task' ? 'reference' : 'task' })}>
						{item.kind === 'task' ? t('Converter em referência') : t('Converter em ação')}
					</button>
					<button role="menuitem" onclick={() => run('toProject')}>{t('Transformar em projeto')}</button>
					{#if onmove}
						<button role="menuitem" onclick={() => { menu = false; onmove(item.id, -1); }}>{t('Subir')}</button>
						<button role="menuitem" onclick={() => { menu = false; onmove(item.id, 1); }}>{t('Descer')}</button>
					{/if}
					<button role="menuitem" class="danger" onclick={() => run('trash')}>{t('Excluir')}</button>
				{/if}
			</div>
		{/if}
	</div>
	{#if trailing}
		<div class="trail">{@render trailing()}</div>
	{/if}
</div>
{#if error}<p class="error">{t.msg(error)}</p>{/if}
{#if open}
	<ItemEditor {item} {projects} {areas} {contacts} {tags} onclose={() => (open = false)} />
{/if}

<style>
	.chip.tinted {
		background: color-mix(in srgb, var(--tint) 22%, transparent);
		color: var(--tint);
	}
	.startdate {
		font-size: 0.8rem;
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		color: var(--accent);
		border-radius: 4px;
		padding: 0.08rem 0.45rem;
		margin-right: 0.35rem;
		white-space: nowrap;
	}
	.startdate.late {
		background: color-mix(in srgb, var(--danger) 18%, transparent);
		color: var(--danger);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--row-gap);
		padding: var(--row-pad) 0.5rem var(--row-pad) 1.15rem;
		font-size: var(--row-font);
		border-bottom: 1px solid var(--border);
		/* Mesmo raio dos cartões de projeto/objetivo: a faixa de área curva igual em linhas e cartões. */
		border-radius: 10px;
		position: relative;
		box-shadow: inset 3px 0 0 var(--area, color-mix(in srgb, var(--muted) 45%, transparent));
	}
	/* Aberto, o editor assume o lugar da linha; ela segue no DOM para os atalhos de teclado. */
	.row.open {
		display: none;
	}
	.row.done .title {
		text-decoration: line-through;
		color: var(--muted);
	}
	/* Fora do fluxo: ocupa só o recuo à esquerda, então não afasta o checkbox da faixa de área. */
	.handle {
		position: absolute;
		left: 0.3rem;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		padding: 0.35rem 0.2rem;
		cursor: grab;
		color: var(--muted);
		user-select: none;
		opacity: 0;
		transition: opacity 0.12s ease;
	}
	.row:hover .handle {
		opacity: 1;
	}
	.title {
		flex: 1;
		text-align: left;
		background: none;
		border: none;
		color: inherit;
		padding: 0;
		font: inherit;
		cursor: pointer;
	}
	.chip {
		font-size: 0.8rem;
		padding: 0.15rem 0.55rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
		text-decoration: none;
	}
	.small {
		font-size: 0.8rem;
	}
	/* Regra dos 2 minutos: destacada para ser resolvida na hora, não arquivada. */
	.two {
		color: var(--accent);
		font-weight: 600;
	}
	.ico,
	.note-ico {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}
	.note-ico {
		vertical-align: middle;
		margin-left: 0.35rem;
	}
	.badge {
		display: inline-flex;
		color: var(--muted);
	}
	.due {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.due.late {
		color: var(--danger);
	}
	.doneat {
		font-size: 0.78rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.star {
		background: none;
		border: none;
		color: var(--muted);
		cursor: pointer;
		font-size: 1rem;
	}
	.star.on {
		color: var(--star);
	}
	.menu-wrap {
		position: relative;
	}
	.trail {
		display: flex;
		align-items: center;
		color: var(--muted);
	}
	/* Snippet de linha sempre presente via ItemList, mas vazio quando não há ação extra. */
	.trail:empty {
		display: none;
	}
	.menu {
		position: absolute;
		right: 0;
		top: 100%;
		z-index: 20;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		min-width: 14rem;
		display: flex;
		flex-direction: column;
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
	}
	.menu button {
		background: none;
		border: none;
		color: inherit;
		text-align: left;
		padding: 0.5rem 0.75rem;
		cursor: pointer;
		font: inherit;
	}
	.menu button:hover {
		background: var(--surface-2);
	}
	.menu .danger {
		color: var(--danger);
	}
	.error {
		color: var(--danger);
		font-size: 0.9rem;
		margin: 0.2rem 0;
	}
</style>
