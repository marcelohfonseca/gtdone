<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { postAction } from '#lib/client/actions.ts';
	import { celebrate } from '#lib/client/celebrate.ts';
	import { confettiBurst } from '#lib/client/confetti.ts';
	import { playCompleteSound } from '#lib/client/sounds.ts';
	import { CELEBRATE_EVENT, celebrationFor, type CelebrateDetail } from '#lib/celebration.ts';
	import { LIST_META, somedayClearNotice, type ListName } from '#lib/gtd/core.ts';
	import { MODES, type Mode } from '#lib/modes.ts';
	import Composer from '#lib/components/Composer.svelte';
	import DateField from '#lib/components/DateField.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { providePrefs } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';
	import { GO_KEYS, SHORTCUTS } from '#lib/shortcuts.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';
	import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from '#lib/sidebar.ts';
	import ManageTags from '#lib/components/ManageTags.svelte';
	import { tick } from 'svelte';
	import { translate, translateMessage } from '#lib/i18n/index.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	providePrefs(() => data.prefs);
	const t = (text: string, params?: Record<string, string | number>) => translate(data.prefs.lang, text, params);

	let mode = $state<Mode | null>(null);
	let help = $state(false);
	let selectedId = $state<number | null>(null);
	let newMenu = $state(false);
	let settingsMenu = $state(false);
	let manageTags = $state(false);
	let sidebarOpen = $state(false);
	let collapsedChoice = $state<boolean | null>(null);
	let projectsCollapsed = $state(false);
	let goalsCollapsed = $state(false);
	let tagsCollapsed = $state(false);
	let searchInput: HTMLInputElement | undefined = $state();
	let scheduleDialog: HTMLDialogElement | undefined = $state();
	// Instância do DateField (expõe focus()).
	let scheduleDateInput: { focus: () => void } | undefined = $state();
	let scheduleItemId = $state<number | null>(null);
	let scheduleDate = $state('');
	let scheduleError = $state('');
	// Diálogos nativos de "Gerenciar tags" e "Atalhos": sempre montados, o estado
	// booleano comanda showModal/close (o nativo dá focus trap, Esc e devolução
	// de foco ao gatilho de graça, como o diálogo de agendamento).
	let manageTagsDialog: HTMLDialogElement | undefined = $state();
	let helpDialog: HTMLDialogElement | undefined = $state();
	// Menus do cabeçalho ("Novo item", seletor de área): tolerância de tempo ao tirar o
	// cursor — atravessar o espaçamento entre o botão e a caixa não fecha; só fecha se o
	// cursor não voltar em ~350ms (só mouse; reentrar cancela).
	function createGraceClose(close: () => void) {
		let timer: ReturnType<typeof setTimeout> | undefined;
		return {
			arm() {
				clearTimeout(timer);
				timer = setTimeout(close, 350);
			},
			cancel() {
				clearTimeout(timer);
			}
		};
	}
	let areaMenu = $state(false);
	const newMenuClose = createGraceClose(() => (newMenu = false));
	const areaMenuClose = createGraceClose(() => (areaMenu = false));
	const settingsMenuClose = createGraceClose(() => (settingsMenu = false));

	const path = $derived(page.url.pathname);
	$effect(() => {
		void path;
		sidebarOpen = false;
		settingsMenu = false;
	});

	$effect(() => {
		const root = document.documentElement;
		root.dataset.theme = data.prefs.theme;
		root.dataset.accent = data.prefs.accent;
		root.dataset.density = data.prefs.density;
		// Kebab-case para casar com o atributo renderizado pelo hooks.server.
		root.setAttribute('data-content-alignment', data.prefs.contentAlignment);
		root.lang = data.prefs.lang;
	});

	// A cor da área selecionada sobrepõe o destaque geral.
	$effect(() => {
		const root = document.documentElement;
		if (currentAreaColor) root.style.setProperty('--accent-pick', currentAreaColor);
		else root.style.removeProperty('--accent-pick');
		return () => root.style.removeProperty('--accent-pick');
	});

	// Som/confete de conclusão: quem conclui avisa pelo evento `gtdone:celebrate`
	// e só este lugar conhece as preferências e decide o que acontece.
	$effect(() => {
		const handler = (ev: Event) => {
			const detail = (ev as CustomEvent<CelebrateDetail>).detail;
			if (!detail) return;
			const { sound, confetti } = celebrationFor(
				detail.kind,
				data.prefs.completeSound,
				data.prefs.completeConfetti
			);
			if (sound) playCompleteSound(sound);
			if (confetti) confettiBurst({ x: detail.x, y: detail.y, colors: detail.colors });
		};
		window.addEventListener(CELEBRATE_EVENT, handler);
		return () => window.removeEventListener(CELEBRATE_EVENT, handler);
	});

	// Estado → diálogo nativo: o booleano comanda showModal/close; o onclose
	// zera o estado (Esc incluído) e este efeito só confirma o estado do DOM.
	// Guard de .open: showModal num diálogo já aberto lança InvalidStateError.
	$effect(() => {
		if (manageTags) {
			if (!manageTagsDialog?.open) manageTagsDialog?.showModal();
		} else manageTagsDialog?.close();
	});
	$effect(() => {
		if (help) {
			if (!helpDialog?.open) helpDialog?.showModal();
		} else helpDialog?.close();
	});

	// "Agendar…" do menu da linha (ItemRow): abre o mesmo diálogo nativo do
	// arraste para Agendadas — evento na window, como o gtdone:focus-tags.
	$effect(() => {
		const handler = (ev: Event) => {
			const detail = (ev as CustomEvent<{ id: number }>).detail;
			if (detail) openScheduleDialog(detail.id);
		};
		window.addEventListener('gtdone:schedule', handler);
		return () => window.removeEventListener('gtdone:schedule', handler);
	});

	$effect(() => {
		void path;
		selectedId = null;
	});

	$effect(() => {
		const id = selectedId;
		void data;
		void tick().then(() => {
			for (const r of rows()) r.classList.toggle('kbd-selected', Number(r.dataset.id) === id);
		});
	});

	const collapsed = $derived(collapsedChoice ?? data.sidebarCollapsed);
	const tip = (label: string) => (collapsed ? t(label) : undefined);

	function toggleSidebar() {
		collapsedChoice = !collapsed;
		const secure = location.protocol === 'https:' ? '; secure' : '';
		document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? SIDEBAR_COLLAPSED : 'expanded'}; path=/; max-age=31536000; samesite=lax${secure}`;
	}

	const tagQuery = $derived(data.filter.tagId ? `?tag=${data.filter.tagId}` : '');
	const NO_TAGS = 'none';

	const GROUP_A = $derived<ListName[]>(
		(['inbox', 'next', 'later', 'waiting', 'scheduled', 'someday'] as ListName[]).filter(
			(l) => !((l === 'later' && data.prefs.later === 'off') || (l === 'waiting' && data.prefs.waiting === 'off'))
		)
	);
	const sidebarLists = $derived(GROUP_A.filter((list) => list !== 'inbox'));
	let showInactive = $state(false);
	$effect(() => {
		showInactive = localStorage.getItem('gtdone.showInactive') === '1';
	});
	function toggleInactive() {
		showInactive = !showInactive;
		localStorage.setItem('gtdone.showInactive', showInactive ? '1' : '0');
	}
	$effect(() => {
		projectsCollapsed = localStorage.getItem('gtdone.projectsCollapsed') === '1';
		goalsCollapsed = localStorage.getItem('gtdone.goalsCollapsed') === '1';
		tagsCollapsed = localStorage.getItem('gtdone.tagsCollapsed') === '1';
	});
	function toggleProjects() {
		projectsCollapsed = !projectsCollapsed;
		localStorage.setItem('gtdone.projectsCollapsed', projectsCollapsed ? '1' : '0');
	}
	function toggleGoals() {
		goalsCollapsed = !goalsCollapsed;
		localStorage.setItem('gtdone.goalsCollapsed', goalsCollapsed ? '1' : '0');
	}
	function toggleTags() {
		tagsCollapsed = !tagsCollapsed;
		localStorage.setItem('gtdone.tagsCollapsed', tagsCollapsed ? '1' : '0');
	}
	const currentAreaColor = $derived(tintCss(data.areas.find((a) => a.id === data.filter.area)?.color));
	// Cor da área por id, para tintar o ícone de projetos/objetivos na barra lateral.
	const areaColors = $derived(
		new Map(data.areas.filter((a) => a.color).map((a) => [a.id, tintCss(a.color) as string]))
	);
	const sidebarProjects = $derived(
		data.sidebarProjects.filter((p) => data.prefs.sequentialSidebar === 'on' || !p.sequential)
	);

	function tagHref(id: number | 'none') {
		const next = new URL(page.url.href);
		if (data.filter.tagId === id) next.searchParams.delete('tag');
		else next.searchParams.set('tag', String(id));
		return next.pathname + next.search;
	}

	function badge(list: ListName): number {
		if (data.prefs.counts === 'all' && list in data.counts.lists) {
			return data.counts.lists[list as keyof typeof data.counts.lists];
		}
		if (list === 'inbox') return data.counts.inbox;
		if (list === 'waiting') return data.counts.waiting;
		if (list === 'focus') return data.counts.focus;
		return 0;
	}

	function onKey(e: KeyboardEvent) {
		const el = e.target as HTMLElement;
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (el.closest('input, textarea, select, dialog, [contenteditable]')) return;
		if (e.key === 'Escape') {
			help = false;
			newMenu = false;
			areaMenu = false;
			settingsMenu = false;
			return;
		}
		// Algum menu/popup aberto (cabeçalho ou página, como os das Preferências):
		// as teclas não viram atalhos enquanto ele estiver na tela.
		if (document.querySelector('[role="menu"]')) return;
		if (e.key === '/') {
			e.preventDefault();
			searchInput?.focus();
			return;
		}
		if (e.key === '?') {
			e.preventDefault();
			help = !help;
			return;
		}
		if (e.key === '[') {
			e.preventDefault();
			toggleSidebar();
			return;
		}
		if (GO_KEYS[e.key] && !(GO_KEYS[e.key] === '/reference' && data.prefs.reference === 'hide')) {
			e.preventDefault();
			void goto(GO_KEYS[e.key]);
			return;
		}
		if (itemKey(e)) return;
		const found = MODES.find((m) => m.key === e.key.toLowerCase());
		if (found) {
			e.preventDefault();
			mode = found;
			newMenu = false;
		}
	}

	function rows(): HTMLElement[] {
		return [...document.querySelectorAll<HTMLElement>('main .row[data-id]')];
	}

	function select(id: number | null) {
		selectedId = id;
		if (id != null) {
			document.querySelector(`main .row[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
		}
	}

	// Concluir pelo atalho "c": celebra como o checkbox da linha — só quando a
	// ação realmente fecha (linha ainda não concluída) e a action teve sucesso.
	async function completeSelected(row: HTMLElement) {
		const was = row.classList.contains('done');
		const err = await postAction('complete', { id: selectedId });
		flashError(err);
		if (!err && !was) celebrate('item');
	}

	// Erros das actions disparadas por atalho (c, d, *, Delete) ou arraste:
	// aviso curto no rodapé, sem sujar a linha — a lista nem sempre tem onde mostrar.
	let shortcutError = $state('');
	let shortcutErrorTimer: ReturnType<typeof setTimeout> | undefined;
	function flashError(err: string | null) {
		if (!err) return;
		shortcutError = err;
		clearTimeout(shortcutErrorTimer);
		shortcutErrorTimer = setTimeout(() => (shortcutError = ''), 4000);
	}

	// Duplicar não é idempotente: o auto-repeat do teclado segurando "d"
	// dispararia N ações. Um voo por id até a resposta chegar.
	const keyFlights = new Set<number>();
	function postKeyOnce(name: string, id: number) {
		if (keyFlights.has(id)) return;
		keyFlights.add(id);
		void postAction(name, { id })
			.then(flashError)
			.finally(() => keyFlights.delete(id));
	}

	// Atalhos sobre o item selecionado; devolve true quando a tecla foi tratada.
	function itemKey(e: KeyboardEvent): boolean {
		const key = e.key.toLowerCase();
		const all = rows();
		if (key === 'j' || key === 'k') {
			if (!all.length) return false;
			e.preventDefault();
			const idx = all.findIndex((r) => Number(r.dataset.id) === selectedId);
			const next = key === 'j' ? Math.min(idx + 1, all.length - 1) : Math.max(idx - 1, 0);
			select(Number(all[idx === -1 ? 0 : next].dataset.id));
			return true;
		}
		const row = all.find((r) => Number(r.dataset.id) === selectedId);
		if (!row || selectedId == null) return false;
		const id = selectedId;
		if (e.key === 'Enter') {
			if ((e.target as HTMLElement).closest('button, a')) return false;
			e.preventDefault();
			row.querySelector<HTMLElement>('.title')?.click();
		} else if (key === 'e') {
			e.preventDefault();
			const opened = row.nextElementSibling?.matches('form.editor') ?? false;
			if (!opened) row.querySelector<HTMLElement>('.title')?.click();
			void tick().then(() => window.dispatchEvent(new CustomEvent('gtdone:focus-tags')));
		} else if (key === 'c') void completeSelected(row);
		else if (key === 'd') postKeyOnce('duplicate', id);
		else if (e.key === '*') {
			const starred = row.querySelector('.star.on') != null;
			void postAction('star', { id, starred: starred ? 0 : 1 }).then(flashError);
		} else if (e.key === 'Delete') postKeyOnce('trash', id);
		else return false;
		e.preventDefault();
		return true;
	}

	// Arrastar um item da lista para a barra lateral: move de lista, atribui projeto, foca, conclui ou exclui.
	const DRAG_TYPE = 'application/x-gtdone-item';
	const DATES_DRAG_TYPE = 'application/x-gtdone-item-dates';
	const PROJECT_DRAG_TYPE = 'application/x-gtdone-project';
	const PROJECT_DATES_DRAG_TYPE = 'application/x-gtdone-project-dates';
	const PROJECT_DROP_STATES = { next: 'active', later: 'later', someday: 'someday' } as const;
	let dropOver: HTMLElement | null = null;
	const dropTarget = (e: DragEvent) => (e.target as HTMLElement).closest<HTMLElement>('[data-drop]');
	const projectDropState = (drop?: string) => {
		if (!drop?.startsWith('state:')) return null;
		const list = drop.slice('state:'.length);
		return list in PROJECT_DROP_STATES ? PROJECT_DROP_STATES[list as keyof typeof PROJECT_DROP_STATES] : null;
	};

	function clearOver() {
		dropOver?.classList.remove('drop-over');
		dropOver = null;
	}

	function dragOver(e: DragEvent) {
		const types = e.dataTransfer?.types;
		const projectDrag = types?.includes(PROJECT_DRAG_TYPE) ?? false;
		if (!types?.includes(DRAG_TYPE) && !projectDrag) return;
		const el = dropTarget(e);
		if (!el || (projectDrag && !projectDropState(el.dataset.drop))) return clearOver();
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		if (el !== dropOver) {
			clearOver();
			dropOver = el;
			el.classList.add('drop-over');
		}
	}

	function dragLeave(e: DragEvent) {
		if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) clearOver();
	}

	function tomorrowDateInput() {
		const date = new Date();
		date.setDate(date.getDate() + 1);
		return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
	}

	function openScheduleDialog(id: number) {
		scheduleItemId = id;
		scheduleDate = tomorrowDateInput();
		scheduleError = '';
		if (!scheduleDialog?.open) scheduleDialog?.showModal();
		// bind:value já mostra a data no formato da preferência; só falta o foco.
		scheduleDateInput?.focus();
	}

	async function scheduleDroppedItem(e: SubmitEvent) {
		e.preventDefault();
		if (scheduleItemId == null || !scheduleDate) return;
		const error = await postAction('move', {
			id: scheduleItemId,
			state: 'scheduled',
			startsAt: scheduleDate
		});
		if (error) {
			scheduleError = translateMessage(data.prefs.lang, error);
			return;
		}
		scheduleDialog?.close();
	}

	async function dropOnSidebar(e: DragEvent) {
		const projectDrag = e.dataTransfer?.types.includes(PROJECT_DRAG_TYPE) ?? false;
		const id = Number(e.dataTransfer?.getData(projectDrag ? PROJECT_DRAG_TYPE : DRAG_TYPE));
		const target = dropTarget(e)?.dataset.drop;
		clearOver();
		if (!id || !target) return;
		if (projectDrag) {
			const state = projectDropState(target);
			if (!state) return;
			e.preventDefault();
			// Algum dia é sem compromisso atual: confirma o zeramento das datas (o
			// arraste do projeto carrega início/prazo para este aviso).
			if (state === 'someday') {
				let d: number | null = null;
				let s: number | null = null;
				try {
					({ d, s } = JSON.parse(e.dataTransfer?.getData(PROJECT_DATES_DRAG_TYPE) || '{}'));
				} catch {
					// sem payload confiável, segue sem aviso; o servidor zera de qualquer forma
				}
				const notice = somedayClearNotice(d, s, null);
				if (notice && !confirm(t(notice))) return;
			}
			const error = await postAction('moveProject', { id, state });
			if (error) alert(translateMessage(data.prefs.lang, error));
			return;
		}
		e.preventDefault();
		const [kind, arg] = target.split(':');
		if (kind === 'state' && arg === 'scheduled') {
			openScheduleDialog(id);
			return;
		}
		if (kind === 'state' && arg === 'someday') {
			// Algum dia é sem compromisso atual: confirma o zeramento de datas/repetição
			// (o arraste carrega os campos do item para este aviso).
			let d: number | null = null;
			let s: number | null = null;
			let r: string | null = null;
			try {
				({ d, s, r } = JSON.parse(e.dataTransfer?.getData(DATES_DRAG_TYPE) || '{}'));
			} catch {
				// sem payload confiável, segue sem aviso; o servidor zera de qualquer forma
			}
			const notice = somedayClearNotice(d, s, r);
			if (notice && !confirm(t(notice))) return;
		}
		let err: string | null = null;
		if (kind === 'state') err = await postAction('move', { id, state: arg });
		else if (kind === 'project') err = await postAction('edit', { id, projectId: arg });
		else if (kind === 'focus') err = await postAction('star', { id, starred: 1 });
		else if (kind === 'completed') {
			// Mesma celebração do checkbox: só se a ação ainda não estava concluída.
			const was = document.querySelector(`main .row[data-id="${id}"]`)?.classList.contains('done') ?? false;
			err = await postAction('complete', { id });
			if (!err && !was) celebrate('item');
		} else if (kind === 'trash') err = await postAction('trash', { id });
		if (err) alert(translateMessage(data.prefs.lang, err));
	}

	async function pickArea(value: string) {
		areaMenu = false;
		await postAction('setArea', { area: value });
	}
	const areaLabel = $derived(
		data.filter.area === 'none'
			? t('Sem área')
			: data.areas.find((a) => a.id === data.filter.area)?.name ?? t('Todas as áreas')
	);

	function search(e: SubmitEvent) {
		e.preventDefault();
		const q = new FormData(e.currentTarget as HTMLFormElement).get('q');
		void goto(`/search?q=${encodeURIComponent(String(q ?? ''))}`);
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="shell">
	<aside class:open={sidebarOpen} class:collapsed>
		<div class="sidebar-head">
			<a class="brand" href="/inbox">GTDone</a>
			<button
				type="button"
				class="collapse-toggle"
				aria-label={t('Barra lateral')}
				aria-expanded={!collapsed}
				aria-controls="sidebar-nav"
				title={`${t(collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral')} ( [ )`}
				onclick={toggleSidebar}><Icon name={collapsed ? 'panel-open' : 'panel-close'} /></button>
		</div>
		<nav id="sidebar-nav" aria-label={t('Listas')} ondragover={dragOver} ondragleave={dragLeave} ondrop={dropOnSidebar}>
			<div class="sidebar-top">
				<a href={`/inbox${tagQuery}`} class:active={path === '/inbox'} data-drop="state:inbox" title={tip(LIST_META.inbox.label)}>
					<span class="icon"><Icon name="inbox" /></span>
					<span class="label">{t(LIST_META.inbox.label)}</span>
					{#if badge('inbox')}<span class="count">{badge('inbox')}</span>{/if}
				</a>
				<hr />
				{#if data.prefs.focusPosition === 'top'}
					{@render focusLink()}
				{/if}
				{#each sidebarLists as list (list)}
					<a href={`/${list}${tagQuery}`} class:active={path === `/${list}`} data-drop={`state:${list}`} title={tip(LIST_META[list].label)}>
						<span class="icon"><Icon name={list} /></span>
						<span class="label">{t(LIST_META[list].label)}</span>
						{#if badge(list)}<span class="count">{badge(list)}</span>{/if}
					</a>
				{/each}
				<hr />
				{#if data.prefs.focusPosition === 'bottom'}
					{@render focusLink()}
				{/if}
			</div>
			<div class="sidebar-scroll">
				{#if data.prefs.calendar === 'on' || data.prefs.kanban === 'on'}
					<h4 class="expanded-only">{t('Visualizações')}</h4>
					{#if data.prefs.calendar === 'on'}
						<a href={`/calendar${tagQuery}`} class:active={path === '/calendar'} title={tip('Calendário')}>
							<span class="icon"><Icon name="calendar" /></span>
							<span class="label">{t('Calendário')}</span>
						</a>
					{/if}
					{#if data.prefs.kanban === 'on'}
						<a href="/kanban" class:active={path === '/kanban' || path.startsWith('/kanban/')} title={tip('Kanban')}>
							<span class="icon"><Icon name="kanban" /></span>
							<span class="label">Kanban</span>
						</a>
					{/if}
				{/if}
				<hr class="rail-only" />
				<a class="rail-only" href="/projects" class:active={path === '/projects'} title={tip('Projetos')}>
					<span class="icon"><Icon name="project" /></span>
					<span class="label">{t('Projetos')}</span>
				</a>
				<a class="rail-only" href="/goals" class:active={path === '/goals'} title={tip('Objetivos')}>
					<span class="icon"><Icon name="goal" /></span>
					<span class="label">{t('Objetivos')}</span>
				</a>
				<a class="rail-only" href="/tags" class:active={path === '/tags' || path.startsWith('/tags/')} title={tip('Tags')}>
					<span class="icon"><Icon name="tag" /></span>
					<span class="label">{t('Tags')}</span>
				</a>
				<div class="expanded-only">
					<h4 class="sidebar-section">
						<a class="h4link" href="/projects">{t('Projetos')}</a>
						<button
							type="button"
							class="section-toggle"
							aria-label={`${t('Projetos')}: ${t(projectsCollapsed ? 'Mostrar' : 'Ocultar')}`}
							aria-expanded={!projectsCollapsed}
							onclick={toggleProjects}><Icon name={projectsCollapsed ? 'chevron-right' : 'chevron-down'} size={14} /></button>
					</h4>
					{#if !projectsCollapsed}
						{#each sidebarProjects as p (p.id)}
							{@const projectCount = data.prefs.counts === 'all' ? p.openCount : p.overdueCount}
							{@const tint = p.areaId != null ? (areaColors.get(p.areaId) ?? null) : null}
							<a
								href={`/projects/${p.id}`}
								class="dense"
								class:active={path === `/projects/${p.id}`}
								class:tinted={tint}
								style:--tint={tint}
								data-drop={`project:${p.id}`}
								aria-label={p.stalled ? `${p.name}, ${t('sem próxima ação')}` : p.name}
								title={p.stalled ? t('sem próxima ação') : undefined}
							>
								<span class="icon"><Icon name="project" /></span>
								<span class="label">{p.name}</span>
								{#if p.stalled}<span class="stalled-indicator" aria-hidden="true"></span>{/if}
								{#if projectCount}<span class="count">{projectCount}</span>{/if}
							</a>
						{:else}
							{#if !data.inactiveProjects.length || !showInactive}<span class="hint">{t('Nenhum projeto ativo')}</span>{/if}
						{/each}
						{#if showInactive}
							{#each data.inactiveProjects as p (p.id)}
								{@const tint = p.areaId != null ? (areaColors.get(p.areaId) ?? null) : null}
								<a
									class="inactive dense"
									href={`/projects/${p.id}`}
									class:active={path === `/projects/${p.id}`}
									class:tinted={tint}
									style:--tint={tint}
									data-drop={`project:${p.id}`}
								>
									<span class="icon"><Icon name="project" /></span>
									<span class="label">{p.name}</span>
								</a>
							{/each}
						{/if}
						{#if data.inactiveProjects.length}
							<button class="toggle-inactive" onclick={toggleInactive}>
								{showInactive ? t('ocultar projetos inativos') : t('mostrar projetos inativos')}
							</button>
						{/if}
					{/if}
					<h4 class="sidebar-section">
						<a class="h4link" href="/goals">{t('Objetivos')}</a>
						<button
							type="button"
							class="section-toggle"
							aria-label={`${t('Objetivos')}: ${t(goalsCollapsed ? 'Mostrar' : 'Ocultar')}`}
							aria-expanded={!goalsCollapsed}
							onclick={toggleGoals}><Icon name={goalsCollapsed ? 'chevron-right' : 'chevron-down'} size={14} /></button>
					</h4>
					{#if !goalsCollapsed}
						{#each data.sidebarGoals as g (g.id)}
							{@const tint = g.areaId != null ? (areaColors.get(g.areaId) ?? null) : null}
							<a
								href={`/goals/${g.id}`}
								class="dense"
								class:active={path === `/goals/${g.id}`}
								class:tinted={tint}
								style:--tint={tint}
							>
								<span class="icon"><Icon name="goal" /></span>
								<span class="label">{g.name}</span>
							</a>
						{:else}
							<span class="hint">{t('Nenhum objetivo ativo')}</span>
						{/each}
					{/if}
					<h4 class="sidebar-section">
						<a class="h4link" href="/tags">{t('Tags')}</a>
						<button
							type="button"
							class="section-toggle"
							aria-label={`${t('Tags')}: ${t(tagsCollapsed ? 'Mostrar' : 'Ocultar')}`}
							aria-expanded={!tagsCollapsed}
							onclick={toggleTags}><Icon name={tagsCollapsed ? 'chevron-right' : 'chevron-down'} size={14} /></button>
					</h4>
					{#if data.tags.length && !tagsCollapsed}
						<div class="tags">
							<a class="tag none" class:active={data.filter.tagId === NO_TAGS} href={tagHref(NO_TAGS)}>{t('Sem tags')}</a>
							{#each data.tags as t (t.id)}
								<a
									class="tag"
									class:tinted={t.color}
									style:--tint={tintCss(t.color) ?? undefined}
									class:active={data.filter.tagId === t.id}
									href={tagHref(t.id)}>#{t.name}</a
								>
							{/each}
						</div>
					{/if}
				</div>
			</div>
			<div class="sidebar-bottom">
				<hr />
				{#if data.prefs.reference === 'show'}
					<a href="/reference" class:active={path === '/reference'} title={tip('Referência')}>
						<span class="icon"><Icon name="reference" /></span>
						<span class="label">{t('Referência')}</span>
					</a>
				{/if}
				<a href="/review" class:active={path === '/review'} title={tip('Revisão semanal')}>
					<span class="icon"><Icon name="review" /></span>
					<span class="label">{t('Revisão semanal')}</span>
				</a>
				<a href="/logbook" class:active={path === '/logbook'} data-drop="completed" title={tip(LIST_META.logbook.label)}>
					<span class="icon"><Icon name="logbook" /></span>
					<span class="label">{t(LIST_META.logbook.label)}</span>
				</a>
				<a href="/trash" class:active={path === '/trash'} data-drop="trash" title={tip(LIST_META.trash.label)}>
					<span class="icon"><Icon name="trash" /></span>
					<span class="label">{t(LIST_META.trash.label)}</span>
				</a>
			</div>
		</nav>
	</aside>

	<div class="main">
		<header>
			<button class="ghost burger" aria-label={t('Menu')} onclick={() => (sidebarOpen = !sidebarOpen)}><Icon name="menu" /></button>
			<!-- Mesma tolerância do menu "Novo item": só mouse, reentrar cancela. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="menu-wrap"
				onpointerenter={areaMenuClose.cancel}
				onpointerleave={(e) => { if (e.pointerType === 'mouse') areaMenuClose.arm(); }}
			>
				<button class="areabtn" aria-haspopup="menu" aria-expanded={areaMenu} onclick={() => { areaMenuClose.cancel(); areaMenu = !areaMenu; }}>
					{#if currentAreaColor}<span class="dot" style:background={currentAreaColor} aria-hidden="true"></span>{/if}
					<span class="lbl">{areaLabel}</span>
					<Icon name="chevron-down" size={14} />
				</button>
				{#if areaMenu}
					<div class="menu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
						<span class="menu-title">{t('Filtrar por área…')}</span>
						<button role="menuitem" class:on={data.filter.area == null} onclick={() => pickArea('')}>
							<span>{t('Todas as áreas')}</span>
							{#if data.filter.area == null}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
						{#each data.areas as a (a.id)}
							<button role="menuitem" class:on={data.filter.area === a.id} onclick={() => pickArea(String(a.id))}>
								<span class="opt"><span class="dot" style:background={tintCss(a.color) ?? 'var(--muted)'} aria-hidden="true"></span>{a.name}</span>
								{#if data.filter.area === a.id}<span class="chk" aria-hidden="true">✓</span>{/if}
							</button>
						{/each}
						<button role="menuitem" class:on={data.filter.area === 'none'} onclick={() => pickArea('none')}>
							<span>{t('Sem área')}</span>
							{#if data.filter.area === 'none'}<span class="chk" aria-hidden="true">✓</span>{/if}
						</button>
					</div>
				{/if}
			</div>
			<!-- Fecha ao tirar o cursor com tolerância de 350ms (reentrar cancela); só mouse. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="menu-wrap"
				onpointerenter={newMenuClose.cancel}
				onpointerleave={(e) => { if (e.pointerType === 'mouse') newMenuClose.arm(); }}
			>
				<button class="primary newitem" aria-haspopup="menu" aria-expanded={newMenu} onclick={() => { newMenuClose.cancel(); newMenu = !newMenu; }}><Icon name="plus" size={15} /> {t('Novo item')} <Icon name="chevron-down" size={14} /></button>
				{#if newMenu}
					<div class="menu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
						<span class="menu-title">{t('Criar novo…')}</span>
						{#each MODES as m (m.key)}
							<button role="menuitem" onclick={() => { mode = m; newMenu = false; }}>
								<span>{t(m.label)}</span><kbd>{m.key.toUpperCase()}</kbd>
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<form class="search" onsubmit={search}>
				<Icon name="search" size={15} />
				<input bind:this={searchInput} name="q" type="search" aria-label={t('Buscar')} placeholder={t('Buscar') + ' ( / )'} value={page.url.searchParams.get('q') ?? ''} />
			</form>
			<!-- Mesma tolerância dos outros menus do cabeçalho: só mouse, reentrar cancela. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="menu-wrap"
				onpointerenter={settingsMenuClose.cancel}
				onpointerleave={(e) => { if (e.pointerType === 'mouse') settingsMenuClose.arm(); }}
			>
				<button class="ghost" aria-label={t('Configurações')} aria-haspopup="menu" aria-expanded={settingsMenu} onclick={() => { settingsMenuClose.cancel(); settingsMenu = !settingsMenu; }}><Icon name="gear" size={16} /></button>
				{#if settingsMenu}
					<div class="menu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
						<span class="menu-title">{t('Configurações')}</span>
						<button role="menuitem" onclick={() => { manageTags = true; settingsMenu = false; }}>
							<span class="opt"><Icon name="tag" size={15} />{t('Gerenciar tags…')}</span>
						</button>
						<a role="menuitem" href="/settings">
							<span class="opt"><Icon name="sliders" size={15} />{t('Preferências')}</span>
						</a>
						<form method="POST" action="/logout">
							<button role="menuitem"><span class="opt"><Icon name="logout" size={15} />{t('Sair')}</span></button>
						</form>
					</div>
				{/if}
			</div>
		</header>
		<main class:wide={path.startsWith('/kanban/')}>
			{#if data.filter.tagId}
				<p class="filterbar">
					{#if data.filter.tagId === NO_TAGS}{t('Filtrando itens sem tags')}{:else}{t('Filtrando pela tag')} #{data.tags.find((t) => t.id === data.filter.tagId)?.name}{/if}
					<a href={path}>{t('limpar')}</a>
				</p>
			{/if}
			{@render children()}
		</main>
	</div>
</div>

{#snippet focusLink()}
	<a href={`/focus${tagQuery}`} class:active={path === '/focus'} data-drop="focus" title={tip(LIST_META.focus.label)}>
		<span class="icon"><Icon name="focus" /></span>
		<span class="label">{t(LIST_META.focus.label)}</span>
		{#if data.counts.overdue}<span class="count late">{data.counts.overdue}</span>{/if}
		{#if data.counts.focus}<span class="count">{data.counts.focus}</span>{/if}
	</a>
{/snippet}

<Composer bind:mode />

<dialog
	bind:this={scheduleDialog}
	class="schedule-dialog"
	aria-labelledby="schedule-title"
	onclose={() => { scheduleItemId = null; scheduleError = ''; }}
>
	<form class="schedule-form" onsubmit={scheduleDroppedItem}>
		<h2 id="schedule-title">{t('Agendar para')}</h2>
		<label class="schedule-date">
			<span>{t('Data de início')}</span>
			<DateField bind:value={scheduleDate} required picker label={t('Data de início')} bind:this={scheduleDateInput} />
		</label>
		{#if scheduleError}<p class="schedule-error" role="alert">{scheduleError}</p>{/if}
		<div class="schedule-actions">
			<button type="button" class="ghost" onclick={() => scheduleDialog?.close()}>{t('Cancelar')}</button>
			<button type="submit">{t('Salvar')}</button>
		</div>
	</form>
</dialog>

<!-- Sempre montados (showModal exige o elemento no DOM): o estado booleano
     acima comanda abrir/fechar; o dialog nativo dá trap, Esc e foco de volta. -->
<dialog
	bind:this={manageTagsDialog}
	class="help manage"
	aria-label={t('Gerenciar tags…')}
	onclose={() => (manageTags = false)}
>
	<h3>{t('Gerenciar tags…')}</h3>
	<ManageTags areas={data.areas} contacts={data.contacts} tags={data.tags} onclose={() => (manageTags = false)} />
</dialog>

<dialog
	bind:this={helpDialog}
	class="help"
	aria-label={t('Atalhos de teclado')}
	onclose={() => (help = false)}
>
	<h3>{t('Atalhos de teclado')}</h3>
	<table>
		<tbody>
			{#each SHORTCUTS as s (s.keys)}
				<tr><td><kbd>{s.keys}</kbd></td><td>{t(s.label)}</td></tr>
			{/each}
		</tbody>
	</table>
	<button class="ghost" onclick={() => (help = false)}>{t('Fechar')}</button>
</dialog>

{#if shortcutError}
	<div class="shortcut-error" role="status">{translateMessage(data.prefs.lang, shortcutError)}</div>
{/if}

<style>
	:global(.row.kbd-selected) {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.shortcut-error {
		position: fixed;
		left: 50%;
		transform: translateX(-50%);
		bottom: 1.25rem;
		background: var(--surface);
		color: var(--danger);
		border: 1px solid var(--danger);
		border-radius: 10px;
		padding: 0.5rem 0.9rem;
		font-size: 0.9rem;
		max-width: min(90vw, 30rem);
		z-index: 70;
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.25);
	}
	/* Diálogos nativos: fechados ficam display:none (padrão do UA); abertos vão
	   para a top layer centrados. O ::backdrop replica o scrim antigo. */
	.help {
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 0.6rem;
		padding: 1rem 1.25rem;
		max-width: 38rem;
		max-height: 85vh;
		overflow: auto;
	}
	.help::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	.manage {
		width: min(30rem, 92vw);
		overflow: visible;
	}
	.schedule-dialog {
		width: min(24rem, calc(100vw - 2rem));
		max-width: calc(100vw - 2rem);
		padding: 1rem 1.25rem;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 0.6rem;
	}
	.schedule-dialog::backdrop {
		background: rgb(0 0 0 / 0.5);
	}
	.schedule-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.schedule-form h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.schedule-date {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.schedule-date :global(input.datefield) {
		width: 100%;
		box-sizing: border-box;
	}
	.schedule-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	.schedule-error {
		margin: 0;
		color: var(--danger);
	}
	.help h3 {
		margin-top: 0;
	}
	.help td {
		padding: 0.25rem 0.75rem 0.25rem 0;
		vertical-align: top;
	}
	:global(input[type='checkbox']) {
		appearance: none;
		-webkit-appearance: none;
		flex: none;
		display: inline-grid;
		place-content: center;
		box-sizing: border-box;
		width: 1.1rem;
		height: 1.1rem;
		margin: 0;
		padding: 0;
		vertical-align: middle;
		background: transparent;
		border: 1.5px solid color-mix(in srgb, var(--muted) 75%, transparent);
		border-radius: 0.32rem;
		cursor: pointer;
		transition:
			background 0.12s ease,
			border-color 0.12s ease;
	}
	:global(input[type='checkbox']::before) {
		content: '';
		width: 0.6rem;
		height: 0.32rem;
		border-left: 2px solid #fff;
		border-bottom: 2px solid #fff;
		transform: translateY(-1px) rotate(-45deg) scale(0);
		transition: transform 0.12s ease;
	}
	:global(input[type='checkbox']:checked) {
		background: var(--accent);
		border-color: var(--accent);
	}
	:global(input[type='checkbox']:checked::before) {
		transform: translateY(-1px) rotate(-45deg) scale(1);
	}
	:global(input[type='checkbox']:hover:not(:disabled)) {
		border-color: var(--accent);
	}
	:global(input[type='checkbox']:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	:global(input[type='checkbox']:disabled) {
		opacity: 0.5;
		cursor: default;
	}
	/* Cabeçalho vira toolbar de pílulas: mesma curvatura da busca em todos os controles. */
	header .primary {
		border-radius: 999px;
		padding-left: 1rem;
		padding-right: 1rem;
	}
	/* Botões só de ícone: círculo com a mesma altura dos demais controles.
	   O burger (gaveta mobile) fica de fora — o desktop o esconde em .burger { display: none }. */
	header button.ghost:not(.burger) {
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 2.05rem;
		width: 2.05rem;
		padding: 0;
	}
	:global(button.primary, form button[type='submit']) {
		background: var(--accent);
		color: var(--on-accent);
		border: none;
		border-radius: 0.4rem;
		padding: 0.45rem 0.9rem;
		cursor: pointer;
	}
	:global(button.ghost) {
		background: none;
		border: 1px solid var(--border);
		color: inherit;
		border-radius: 0.4rem;
		padding: 0.3rem 0.6rem;
		cursor: pointer;
	}
	:global(a) {
		color: var(--accent);
	}
	.shell {
		display: flex;
		min-height: 100vh;
	}
	aside {
		width: 16rem;
		flex-shrink: 0;
		background: var(--surface);
		border-right: 1px solid var(--border);
		padding: 1rem 0.5rem;
		display: flex;
		flex-direction: column;
		position: sticky;
		top: 0;
		height: 100vh;
		overflow: hidden;
		box-sizing: border-box;
	}
	.sidebar-head {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0 0.2rem 1rem 0.7rem;
	}
	.brand {
		font-weight: 700;
		font-size: 1.05rem;
		line-height: 1.4;
		letter-spacing: 0.15em;
		text-decoration: none;
		color: var(--text);
	}
	.collapse-toggle {
		all: unset;
		display: grid;
		place-items: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		border-radius: 0.4rem;
		cursor: pointer;
		color: var(--muted);
	}
	.collapse-toggle:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.collapse-toggle:focus-visible {
		outline: 2px solid var(--accent);
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	.sidebar-top,
	.sidebar-bottom {
		flex: none;
	}
	.sidebar-scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	nav a {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		min-height: 2.1rem;
		box-sizing: border-box;
		padding: 0.35rem 0.7rem;
		border-radius: 0.4rem;
		color: var(--text);
		text-decoration: none;
		font-size: 0.94rem;
		line-height: 1.3;
	}
	nav a:hover {
		background: var(--surface-2);
	}
	/* Itens das listas de Projetos/Objetivos da sidebar: um pouco mais compactos
	   que os links das listas principais — só o espaçamento entre eles muda. */
	nav a.dense {
		min-height: 1.85rem;
		padding-block: 0.2rem;
	}
	nav :global(a.drop-over) {
		outline: 2px dashed var(--accent);
		background: color-mix(in srgb, var(--accent) 15%, transparent);
	}
	nav a.active {
		background: var(--surface-2);
		font-weight: 600;
	}
	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.2rem;
		color: var(--muted);
	}
	nav a:hover .icon,
	nav a.active .icon {
		color: var(--text);
	}
	/* Projeto/objetivo com área colorida: o ícone segue a cor da área. */
	nav a.tinted .icon,
	nav a.tinted:hover .icon,
	nav a.tinted.active .icon {
		color: var(--tint);
	}
	nav a.rail-only,
	hr.rail-only {
		display: none;
	}
	.label {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.stalled-indicator {
		width: 0.4rem;
		height: 0.4rem;
		flex: none;
		border-radius: 50%;
		background: var(--warn);
	}
	.count {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.count.late {
		background: var(--danger);
		color: var(--on-danger);
		border-radius: 1rem;
		padding: 0 0.4rem;
	}
	h4 {
		margin: 0.75rem 0.7rem 0.25rem;
		font-size: 0.75rem;
		line-height: 1.3;
		text-transform: uppercase;
		letter-spacing: 0.07em;
		color: var(--muted);
	}
	h4.sidebar-section {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.section-toggle {
		all: unset;
		display: grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		border-radius: 0.3rem;
		cursor: pointer;
		color: var(--muted);
	}
	.section-toggle:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.section-toggle:focus-visible {
		outline: 2px solid var(--accent);
	}
	.hint {
		padding: 0.3rem 0.7rem;
		font-size: 0.82rem;
		line-height: 1.4;
		color: var(--muted);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		padding: 0 0.7rem;
	}
	nav .tag {
		min-height: 0;
		padding: 0.05rem 0.5rem;
		border-radius: 1rem;
		background: var(--surface-2);
		font-size: 0.74rem;
		line-height: 1.35;
	}
	nav .tag.none {
		background: transparent;
		box-shadow: inset 0 0 0 1px var(--border);
		color: var(--muted);
	}
	nav .tag.tinted {
		background: color-mix(in srgb, var(--tint) 22%, transparent);
		color: var(--tint);
	}
	nav .tag.active {
		background: var(--accent);
		box-shadow: none;
		color: var(--on-accent);
	}
	/* Seletor de área do cabeçalho: botão com bolinha da cor + rótulo, menu igual ao "Novo item". */
	.areabtn {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 0.3rem 0.7rem;
		color: var(--text);
		cursor: pointer;
		font: inherit;
		max-width: 15rem;
	}
	.areabtn:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.areabtn .lbl {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.areabtn .dot,
	.menu .dot {
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 50%;
		flex: none;
	}
	.menu .opt {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.menu .opt :global(svg) {
		color: var(--muted);
	}
	.menu .chk {
		color: var(--accent);
		font-weight: 700;
	}
	nav a.inactive {
		opacity: 0.65;
	}
	.toggle-inactive {
		all: unset;
		cursor: pointer;
		font-size: 0.78rem;
		padding: 0.3rem 0.7rem;
		color: var(--muted);
	}
	.toggle-inactive:hover {
		color: var(--text);
		text-decoration: underline;
	}
	nav a.h4link {
		padding: 0;
		min-height: 0;
		flex: 1;
		gap: 0;
		color: inherit;
		font-size: inherit;
		line-height: inherit;
		text-transform: inherit;
		letter-spacing: inherit;
	}
	nav a.h4link:hover {
		background: none;
		color: var(--text);
	}
	hr {
		border: none;
		border-top: 1px solid var(--border);
		margin: 0.55rem 0;
		width: 100%;
	}
	.main {
		flex: 1;
		min-width: 0;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.75rem 1.25rem;
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		background: var(--bg);
		z-index: 10;
	}
	/* Busca: pílula suave com ícone; o foco acende a borda no destaque e alonga o campo. */
	.search {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 0.28rem 0.8rem;
		color: var(--muted);
		transition:
			border-color 0.12s ease,
			background 0.12s ease;
	}
	.search:focus-within {
		border-color: color-mix(in srgb, var(--accent) 55%, var(--border));
		background: var(--surface);
	}
	.search:focus-within :global(svg) {
		color: var(--accent);
	}
	.search input {
		border: none;
		background: none;
		outline: none;
		padding: 0;
		font: inherit;
		color: var(--text);
		width: 11rem;
		max-width: 42vw;
		transition: width 0.15s ease;
	}
	.search:focus-within input {
		width: 14rem;
	}
	.search input::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}
	.burger {
		display: none;
	}
	main {
		max-width: 56rem;
		padding: 1.5rem;
		margin: 0 auto;
	}
	:global(main > h1) {
		margin: 0 0 0.45rem;
		font-size: 1.65rem;
		line-height: 1.25;
		letter-spacing: -0.025em;
	}
	:global(main > h1.titled) {
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	:global(h1.titled > svg),
	:global(.outcome > svg) {
		color: var(--muted);
	}
	:global(:is(button, a):has(> svg:only-child)) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	:global(main > h1 + p) {
		margin: 0 0 1.25rem;
		color: var(--muted);
		font-size: 0.93rem;
		line-height: 1.5;
	}
	:global(main > h3) {
		margin: 1.5rem 0 0.5rem;
		font-size: 1rem;
		line-height: 1.35;
	}
	main.wide {
		max-width: none;
	}
	:global(:root[data-content-alignment='left']) main {
		margin-left: 0;
		margin-right: auto;
	}
	.filterbar {
		color: var(--muted);
		font-size: 0.9rem;
	}
	.menu-wrap {
		position: relative;
	}
	/* Botão "Novo item" com ícones em vez de símbolos tipográficos. */
	.newitem {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + 0.3rem);
		min-width: 15rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		display: flex;
		flex-direction: column;
		z-index: 30;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
		padding: 0.25rem 0;
	}
	.menu-title {
		padding: 0.35rem 0.9rem;
		font-size: 0.8rem;
		color: var(--muted);
		font-style: italic;
	}
	.menu button,
	.menu a {
		display: flex;
		justify-content: space-between;
		background: none;
		border: none;
		color: var(--text);
		padding: 0.45rem 0.9rem;
		text-decoration: none;
		cursor: pointer;
		text-align: left;
		width: 100%;
		box-sizing: border-box;
		line-height: 1.4;
	}
	.menu button:hover,
	.menu a:hover {
		background: var(--surface-2);
	}
	kbd {
		color: var(--muted);
		font-size: 0.8rem;
	}
	@media print {
		aside,
		header,
		:global(.bulkbar, .filters, .handle, .star, .menu-wrap, .composer, form.editor, .rapid) {
			display: none !important;
		}
		:global(body) {
			background: #fff;
			color: #000;
		}
		main {
			max-width: none;
			padding: 0;
		}
		:global(.row) {
			break-inside: avoid;
		}
	}
	@media (min-width: 801px) {
		aside {
			transition: width 0.15s ease;
		}
		aside.collapsed {
			width: 3.5rem;
			padding-inline: 0.4rem;
		}
		aside.collapsed .sidebar-head {
			justify-content: center;
			padding-inline: 0;
		}
		aside.collapsed .brand,
		aside.collapsed .expanded-only {
			display: none;
		}
		aside.collapsed nav a.rail-only {
			display: flex;
		}
		aside.collapsed hr.rail-only {
			display: block;
		}
		aside.collapsed .sidebar-scroll {
			scrollbar-width: none;
		}
		aside.collapsed nav a {
			position: relative;
			justify-content: center;
			padding-inline: 0;
		}
		aside.collapsed .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		aside.collapsed .count {
			position: absolute;
			top: 0;
			right: 0;
			min-width: 1rem;
			box-sizing: border-box;
			padding: 0 0.25rem;
			border-radius: 1rem;
			background: var(--surface-2);
			border: 1px solid var(--border);
			color: var(--text);
			font-size: 0.65rem;
			line-height: 0.9rem;
			text-align: center;
		}
		aside.collapsed .count.late {
			background: var(--danger);
			border-color: transparent;
			color: var(--on-danger);
		}
		aside.collapsed .count.late ~ .count {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		aside {
			transition: none;
		}
	}
	@media (max-width: 800px) {
		.collapse-toggle {
			display: none;
		}
		aside {
			position: fixed;
			z-index: 40;
			transform: translateX(-100%);
			transition: transform 0.15s;
		}
		aside.open {
			transform: none;
		}
		.burger {
			display: inline-block;
		}
	}
	@media (max-width: 600px) {
		main {
			padding: 1rem;
		}
		.search input {
			width: 6.5rem;
		}
		.search:focus-within input {
			width: 9rem;
		}
	}
</style>
