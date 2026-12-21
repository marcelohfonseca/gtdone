<script lang="ts">
	import { postAction } from '#lib/client/actions.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { useT } from '#lib/prefs-context.ts';
	import { HUES, HUE_LABEL, isHue, tintCss } from '#lib/hues.ts';
	import { onMenuKeydown } from '#lib/ui/menu-keys.ts';

	type Entry = { id: number; name: string; color?: string | null };
	type Kind = 'areas' | 'contacts' | 'tags';
	let {
		areas,
		contacts,
		tags,
		initial = 'areas',
		onclose
	}: { areas: Entry[]; contacts: Entry[]; tags: Entry[]; initial?: Kind; onclose?: () => void } = $props();

	const t = useT();
	const TABS: [Kind, string][] = [
		['areas', 'Áreas'],
		['contacts', 'Contatos'],
		['tags', 'Contextos']
	];
	// Matizes nomeadas: o seletor mostra o tom do tema atual (var(--hue-…)), e cada
	// tema traduz a escolha no seu próprio equilíbrio; hex personalizado segue livre.
	const COLORS: [string, string][] = HUES.map((h) => [h, HUE_LABEL[h]]);
	// Criação em linha no topo da aba (molde da página /tags): Enter cria, sem botão.
	const ADD: Record<Kind, string> = {
		areas: 'Nova área… (Enter para criar)',
		contacts: 'Novo contato… (Enter para criar)',
		tags: 'Nova tag… (Enter para criar)'
	};

	// svelte-ignore state_referenced_locally
	let tab = $state<Kind>(initial);
	let openId = $state<number | null>(null);
	let error = $state('');
	// Criação e renomeação inline no molde do rename do Kanban: sublinha,
	// Enter salva, Esc cancela, foco automático.
	let newName = $state('');
	let addBusy = $state(false);
	let renamingId = $state<number | null>(null);
	let renameValue = $state('');
	let renameInput = $state<HTMLInputElement>();
	let renameBusy = $state(false);
	const entries = $derived({ areas, contacts, tags }[tab]);

	async function run(name: string, data: Record<string, string | number>) {
		error = (await postAction(name, data, `/manage/${tab}`)) ?? '';
		openId = null;
	}

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (addBusy || !newName.trim()) return;
		addBusy = true;
		const err = await postAction('create', { name: newName.trim() }, `/manage/${tab}`);
		addBusy = false;
		error = err ?? '';
		// O campo limpa só quando o cadastro foi criado (o texto não se perde no erro).
		if (!err) newName = '';
	}

	function startRename(e: Entry) {
		openId = null;
		renamingId = e.id;
		renameValue = e.name;
	}

	async function saveRename(e: SubmitEvent) {
		e.preventDefault();
		if (renameBusy || renamingId == null) return;
		const name = renameValue.trim();
		if (!name) return;
		renameBusy = true;
		const err = await postAction('rename', { id: renamingId, name }, `/manage/${tab}`);
		renameBusy = false;
		error = err ?? '';
		if (!err) renamingId = null;
	}

	$effect(() => {
		if (renamingId != null) renameInput?.select();
	});
	function remove(e: Entry) {
		if (confirm(t('Excluir este cadastro? Os itens vinculados não são apagados.'))) void run('delete', { id: e.id });
	}
	function convert(e: Entry) {
		void run('convert', { id: e.id });
	}
	function color(e: Entry, value: string) {
		void run('color', { id: e.id, color: value });
	}
	const isCustom = (e: Entry) => !!e.color && !isHue(e.color);
</script>

<svelte:window onclick={(ev) => { if (openId !== null && !(ev.target as HTMLElement).closest('.row-menu')) openId = null; }} />

<div class="tabs" role="tablist" tabindex="-1" onkeydown={onMenuKeydown}>
	{#each TABS as [k, label] (k)}
		<button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => { tab = k; openId = null; renamingId = null; }}>{t(label)}</button>
	{/each}
</div>

<form class="addline" onsubmit={add}>
	<input
		bind:value={newName}
		placeholder={t(ADD[tab])}
		aria-label={t(ADD[tab])}
		onkeydown={(e) => e.key === 'Escape' && ((newName = ''), e.currentTarget.blur())}
		required
	/>
</form>
<p class="tip">{t('Dica: nos campos de tags, digite @ para pessoas, ! para áreas e # para contextos. Nomes novos são criados automaticamente.')}</p>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<ul>
	{#each entries as e (e.id)}
		<li>
			<span class="icon" style:color={tintCss(e.color) ?? undefined} class:square={tab === 'areas'} style:background={tab === 'areas' ? (tintCss(e.color) ?? 'var(--border)') : undefined}>
				{#if tab === 'contacts'}<Icon name="user" size={15} />{:else if tab === 'tags'}<Icon name="tag" size={15} />{/if}
			</span>
			{#if renamingId === e.id}
			<form class="rename" onsubmit={saveRename}>
				<input
					bind:value={renameValue}
					bind:this={renameInput}
					aria-label={t('Novo nome')}
					required
					onkeydown={(e2) => {
						if (e2.key === 'Escape') {
							e2.preventDefault();
							renamingId = null;
						}
					}}
				/>
				<button type="submit" class="minibtn" aria-label={t('Salvar')} disabled={renameBusy}><Icon name="check" size={14} /></button>
				<button type="button" class="minibtn" aria-label={t('Cancelar')} onclick={() => (renamingId = null)}><Icon name="close" size={14} /></button>
			</form>
		{:else}
			<span class="name">{e.name}</span>
		{/if}
			<div class="row-menu">
				<button class="ghost caret" aria-label={t('Opções')} aria-expanded={openId === e.id} onclick={() => (openId = openId === e.id ? null : e.id)}><Icon name="chevron-down" size={14} /></button>
				{#if openId === e.id}
					<div class="menu" role="menu" tabindex="-1" onkeydown={onMenuKeydown}>
						<span class="cap">{e.name}</span>
						<button role="menuitem" onclick={() => startRename(e)}>{t('Renomear…')}</button>
						<button role="menuitem" class="danger" onclick={() => remove(e)}>{t('Excluir…')}</button>
						{#if tab !== 'areas'}
							<span class="cap">{t('Tipo')}</span>
							<button role="menuitem" onclick={() => tab === 'tags' && convert(e)}><span class="check" aria-hidden="true">{tab === 'contacts' ? '✓' : ''}</span>{t('Pessoa')}</button>
							<button role="menuitem" onclick={() => tab === 'contacts' && convert(e)}><span class="check" aria-hidden="true">{tab === 'tags' ? '✓' : ''}</span>{t('Contexto')}</button>
						{/if}
						<span class="cap">{t('Cor')}</span>
						<button role="menuitem" onclick={() => color(e, '')}><span class="check" aria-hidden="true">{!e.color ? '✓' : ''}</span>{t('nenhuma')}</button>
						{#each COLORS as [c, label] (c)}
							<button role="menuitem" onclick={() => color(e, c)}>
								<span class="check" aria-hidden="true">{e.color === c ? '✓' : ''}</span><i style:background={tintCss(c)}></i>{t(label)}
							</button>
						{/each}
						<label class="custom">
							<span class="check" aria-hidden="true">{isCustom(e) ? '✓' : ''}</span><i class="wheel" style:background={isCustom(e) ? e.color : undefined}></i>{t('Cor personalizada')}
							<input type="color" value={e.color ?? '#888888'} onchange={(ev) => color(e, ev.currentTarget.value)} />
						</label>
					</div>
				{/if}
			</div>
		</li>
	{:else}
		<li class="muted">{t('Nenhum cadastro ainda.')}</li>
	{/each}
</ul>
{#if onclose}
	<!-- Tudo aqui aplica na hora (postAction + invalidação); o botão só fecha,
	     como o "Fechar" do modal de atalhos — nada de "Concluído" que sugere confirmação. -->
	<div class="foot"><button class="ghost" onclick={onclose}>{t('Fechar')}</button></div>
{/if}

<style>
	.tabs {
		display: flex;
		gap: 1.25rem;
		border-bottom: 1px solid var(--border);
		margin-bottom: 1rem;
	}
	.tabs button {
		all: unset;
		cursor: pointer;
		padding: 0.5rem 0.1rem;
		color: var(--muted);
		border-bottom: 2px solid transparent;
	}
	.tabs button.on {
		color: var(--text);
		border-bottom-color: var(--text);
	}
	/* Criação em linha no topo da aba, no molde da página /tags: sublinha,
	   Enter cria, Esc limpa — sem botão. */
	.addline {
		display: flex;
		margin-bottom: 0.75rem;
	}
	.addline input {
		flex: 1;
		min-width: 10rem;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.addline input:focus {
		outline: none;
		border-bottom-color: var(--accent);
	}
	.tip {
		margin: 0 0 0.75rem;
		font-size: 0.78rem;
		color: var(--muted);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.45rem 0.25rem;
	}
	.icon {
		width: 1.1rem;
		display: inline-flex;
		justify-content: center;
		flex: none;
	}
	.icon.square {
		height: 1.1rem;
		border-radius: 3px;
	}
	.name {
		flex: 1;
	}
	/* Renomeação inline na linha (molde do rename do Kanban): sublinha,
	   Enter salva, Esc cancela. */
	.rename {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 0.3rem;
	}
	.rename input {
		flex: 1;
		min-width: 0;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.15rem 0.1rem;
	}
	.rename input:focus {
		outline: none;
		border-bottom-color: var(--accent);
	}
	.minibtn {
		all: unset;
		display: inline-grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 0.3rem;
		color: var(--muted);
		cursor: pointer;
	}
	.minibtn:hover,
	.minibtn:focus-visible {
		background: var(--surface-2);
		color: var(--text);
	}
	.minibtn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.row-menu {
		position: relative;
	}
	.caret {
		display: inline-flex;
		padding: 0 0.4rem;
	}
	.menu {
		position: absolute;
		right: 0;
		top: 100%;
		z-index: 30;
		min-width: 12rem;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		padding: 0.3rem;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
	}
	.menu button,
	.custom {
		all: unset;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.3rem 0.6rem;
		border-radius: 0.3rem;
		cursor: pointer;
		position: relative;
	}
	.menu button:hover,
	.custom:hover {
		background: var(--surface-2);
	}
	.cap {
		font-size: 0.8rem;
		color: var(--muted);
		padding: 0.35rem 0.6rem 0.15rem;
	}
	.check {
		width: 0.9rem;
		font-size: 0.8rem;
	}
	.menu i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 3px;
	}
	.menu i.wheel {
		border-radius: 50%;
		background: conic-gradient(red, yellow, lime, aqua, blue, magenta, red);
	}
	.custom input {
		opacity: 0;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		cursor: pointer;
	}
	.danger {
		color: var(--danger);
	}
	.error {
		color: var(--danger);
	}
	.muted {
		color: var(--muted);
	}
	.foot {
		display: flex;
		justify-content: flex-end;
		margin-top: 1rem;
	}
</style>
