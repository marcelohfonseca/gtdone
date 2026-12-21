<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { useT } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';

	type Entry = { id: number; name: string; color?: string | null };
	type Kind = 'areas' | 'contacts' | 'tags';
	let {
		value = $bindable(''),
		areas,
		contacts,
		tags,
		allowContacts = true
	}: {
		value?: string;
		areas: Entry[];
		contacts: Entry[];
		tags: Entry[];
		allowContacts?: boolean;
	} = $props();

	const t = useT();
	const PREFIX: Record<Kind, string> = { areas: '!', contacts: '@', tags: '#' };
	const BY_PREFIX: Record<string, Kind> = { '!': 'areas', '@': 'contacts', '#': 'tags' };
	const LABEL: Record<Kind, string> = { areas: 'Áreas', tags: 'Contextos', contacts: 'Pessoas' };
	const ORDER = $derived<Kind[]>(allowContacts ? ['areas', 'tags', 'contacts'] : ['areas', 'tags']);

	let query = $state('');
	const bare = (tk: string) => tk.replace(/^[!@#]+/, '');
	const kindOf = (tk: string): Kind => BY_PREFIX[tk[0]] ?? 'tags';
	const tokens = $derived(
		value
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
	);
	const search = $derived.by(() => {
		const raw = query.trim();
		const prefix = /^[!@#]/.test(raw) && (allowContacts || raw[0] !== '@') ? raw[0] : '';
		const name = bare(raw).trim();
		return { kind: prefix ? BY_PREFIX[prefix] : null, name, q: name.toLowerCase() };
	});

	const isSelected = (kind: Kind, name: string) =>
		tokens.some((tk) => kindOf(tk) === kind && bare(tk).toLowerCase() === name.toLowerCase());

	// Nomes já escolhidos que ainda não existem no cadastro (serão criados ao salvar) também aparecem.
	const sections = $derived.by(() => {
		const pools: Record<Kind, Entry[]> = { areas, contacts, tags };
		return ORDER.filter((k) => !search.kind || search.kind === k)
			.map((kind) => {
				const known = pools[kind];
				const pending = tokens
					.filter((tk) => kindOf(tk) === kind)
					.map(bare)
					.filter((n) => n && !known.some((e) => e.name.toLowerCase() === n.toLowerCase()))
					.map((name) => ({ id: -1, name, color: null }));
				return { kind, items: [...known, ...pending].filter((e) => e.name.toLowerCase().includes(search.q)) };
			})
			.filter((s) => s.items.length > 0);
	});
	const createKind = $derived<Kind>(search.kind ?? 'tags');
	const canCreate = $derived(
		search.q !== '' && !sections.some((s) => s.items.some((e) => e.name.toLowerCase() === search.q))
	);

	function write(next: string[]) {
		value = next.length ? `${next.join(', ')}, ` : '';
	}
	// Área, contexto e pessoa são únicos (o servidor usa o primeiro); escolher outro substitui o atual.
	function toggle(kind: Kind, name: string) {
		const mine = (tk: string) => kindOf(tk) === kind && bare(tk).toLowerCase() === name.toLowerCase();
		if (tokens.some(mine)) return write(tokens.filter((tk) => !mine(tk)));
		write([...tokens.filter((tk) => kindOf(tk) !== kind), `${PREFIX[kind]}${name}`]);
	}
	function create() {
		toggle(createKind, search.name);
		query = '';
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const first = sections[0]?.items[0];
		if (first) toggle(sections[0].kind, first.name);
		else if (canCreate) create();
	}
</script>

<div class="phead">
	<input
		data-autofocus
		type="text"
		bind:value={query}
		{onkeydown}
		autocomplete="off"
		placeholder={allowContacts ? t('Buscar ou criar… (! @ #)') : t('Buscar ou criar… (! #)')}
		aria-label={t('Tags')}
	/>
</div>
<div class="pbody" role="listbox" aria-multiselectable="true" aria-label={t('Tags')}>
	{#each sections as s (s.kind)}
		<div class="sec">{t(LABEL[s.kind])}</div>
		{#each s.items as e (`${s.kind}:${e.name}`)}
			{@const on = isSelected(s.kind, e.name)}
			<button type="button" role="option" aria-selected={on} class="opt" onclick={() => toggle(s.kind, e.name)}>
				<span class="dot" class:sq={s.kind === 'areas'} class:ring={s.kind === 'contacts'} style:--c={tintCss(e.color)}></span>
				<span>{e.name}</span>
				{#if on}<span class="chk" aria-hidden="true">✓</span>{/if}
			</button>
		{/each}
	{/each}
	{#if canCreate}
		<button type="button" role="option" aria-selected="false" class="opt" onclick={create}>
			<Icon name="plus" size={14} />
			<span>{t('Criar')} {PREFIX[createKind]}{search.name}</span>
		</button>
	{:else if !sections.length}
		<p class="empty">{t('Sem resultados')}</p>
	{/if}
</div>
