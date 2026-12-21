<script lang="ts">
	import Icon from './Icon.svelte';
	import PropPopover from './PropPopover.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { useT } from '#lib/prefs-context.ts';

	// Popup de Categoria de Algum dia comum aos editores de item e projeto:
	// lista + criação inline de "Nova categoria…" (sublinha no molde das entradas
	// do app — Enter salva, Esc cancela), postando createSomedayCategory daqui.
	let {
		catId,
		categories,
		show = true,
		open = false,
		disabled = false,
		ontoggle,
		onescape,
		onpick
	}: {
		catId: string;
		categories: { id: number; name: string }[];
		show?: boolean;
		open?: boolean;
		disabled?: boolean;
		ontoggle: () => void;
		onescape: () => void;
		onpick: (id: string) => void;
	} = $props();

	const t = useT();
	const summary = $derived(categories.find((c) => String(c.id) === catId)?.name ?? '');

	// Criação em linha dentro do popup: o foco cai no campo assim que abre.
	let creating = $state(false);
	let newName = $state('');
	let createErr = $state('');
	let createBusy = $state(false);
	let nameInput = $state<HTMLInputElement>();

	$effect(() => {
		if (creating) nameInput?.select();
	});

	function startCreate() {
		creating = true;
		createErr = '';
	}

	function cancelCreate() {
		creating = false;
		newName = '';
		createErr = '';
	}

	async function saveCreate() {
		if (createBusy || !newName.trim()) return;
		const name = newName.trim();
		createBusy = true;
		const err = await postAction('createSomedayCategory', { name });
		createBusy = false;
		if (err) {
			createErr = err;
			return;
		}
		// Sucesso: seleciona a recém-criada e fecha, como as demais escolhas
		// (o postAction já invalidou, então a lista chegou atualizada).
		const made = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
		cancelCreate();
		onpick(String(made?.id ?? ''));
	}
</script>

<PropPopover
	id="category"
	icon="category"
	label={t('Categoria')}
	value={summary}
	extra
	{show}
	{disabled}
	{open}
	{ontoggle}
	{onescape}
>
	<div class="pbody" role="listbox" aria-label={t('Categoria')}>
		<button type="button" role="option" class="opt" aria-selected={catId === ''} onclick={() => onpick('')}>
			{t('Sem categoria')}{#if catId === ''}<span class="chk" aria-hidden="true">✓</span>{/if}
		</button>
		{#each categories as c (c.id)}
			<button type="button" role="option" class="opt" aria-selected={catId === String(c.id)} onclick={() => onpick(String(c.id))}>
				{c.name}{#if catId === String(c.id)}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
		{/each}
		{#if creating}
			<!-- Sem <form> (o popup já vive dentro do form.editor): Enter no campo
			     salva aqui e o Esc para no Esc da sublinha, sem fechar o popup. -->
			<div class="newcat">
				<input
					bind:value={newName}
					bind:this={nameInput}
					placeholder={t('Nome da categoria:')}
					aria-label={t('Nome da categoria:')}
					required
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							void saveCreate();
						} else if (e.key === 'Escape') {
							e.preventDefault();
							e.stopPropagation();
							cancelCreate();
						}
					}}
				/>
				<button type="button" class="minibtn" aria-label={t('Salvar')} disabled={createBusy} onclick={saveCreate}>
					<Icon name="check" size={14} />
				</button>
				<button type="button" class="minibtn" aria-label={t('Cancelar')} onclick={cancelCreate}>
					<Icon name="close" size={14} />
				</button>
			</div>
			{#if createErr}<p class="caterr">{t.msg(createErr)}</p>{/if}
		{:else}
			<button type="button" role="option" class="opt" aria-selected="false" onclick={startCreate}>
				<Icon name="plus" size={14} /> {t('Nova categoria…')}
			</button>
		{/if}
	</div>
</PropPopover>

<style>
	/* Entrada sublinhada dentro do popup, no molde das criações do app. */
	.newcat {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.25rem 0.5rem;
	}
	.newcat input {
		flex: 1;
		min-width: 0;
		box-sizing: border-box;
		background: transparent;
		border: 0;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		padding: 0.15rem 0.1rem;
		font-size: 0.9rem;
		color: var(--text);
	}
	.newcat input:focus {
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
	.caterr {
		margin: 0;
		padding: 0.1rem 0.5rem 0.3rem;
		font-size: 0.78rem;
		color: var(--danger);
	}
</style>
