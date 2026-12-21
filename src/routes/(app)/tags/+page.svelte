<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import MenuSelect from '#lib/components/MenuSelect.svelte';
	import SearchPill from '#lib/components/SearchPill.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import type { IconName } from '#lib/icons.ts';
	import type { NamedKind } from '#lib/gtd/organize.ts';
	import { useT } from '#lib/prefs-context.ts';
	import { tintCss } from '#lib/hues.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	let query = $state('');
	let name = $state('');
	let newKind = $state<NamedKind>('tags');
	let error = $state('');

	const SECTIONS: { key: NamedKind; label: string; prefix: string; icon: IconName; hint: string }[] = [
		{ key: 'areas', label: 'Áreas', prefix: '!', icon: 'area', hint: 'Esferas da vida e do trabalho (!)' },
		{ key: 'contacts', label: 'Pessoas', prefix: '@', icon: 'user', hint: 'Quem está ligado a uma ação (@)' },
		{ key: 'tags', label: 'Contextos', prefix: '#', icon: 'tag', hint: 'Onde, com o quê ou em que modo (#)' }
	];
	const NEW_LABEL: Record<NamedKind, string> = { areas: 'Área', contacts: 'Pessoa', tags: 'Contexto' };
	const NEW_PLACEHOLDER: Record<NamedKind, string> = {
		areas: 'Nova área… (Enter para criar)',
		contacts: 'Novo contato… (Enter para criar)',
		tags: 'Nova tag… (Enter para criar)'
	};
	const KIND_OPTIONS: [string, string][] = SECTIONS.map((s) => [s.key, NEW_LABEL[s.key]]);

	const needle = $derived(query.trim().toLocaleLowerCase().replace(/^[!@#]/, ''));
	const sections = $derived(
		SECTIONS.map((s) => ({
			...s,
			total: data[s.key].length,
			entries: needle ? data[s.key].filter((e) => e.name.toLocaleLowerCase().includes(needle)) : data[s.key]
		}))
	);
	const visible = $derived(sections.filter((s) => s.entries.length));
	const totalAll = $derived(sections.reduce((n, s) => n + s.total, 0));

	async function create(e: SubmitEvent) {
		e.preventDefault();
		error = (await postAction('create', { name }, `/manage/${newKind}`)) ?? '';
		if (!error) name = '';
	}
</script>

<svelte:head><title>{t('Tags')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="tag" size={24} />{t('Tags')}</h1>
<p class="subtitle">{t('Áreas, pessoas e contextos que classificam suas ações. Abra um para ver tudo que está ligado a ele.')}</p>

<form class="add" onsubmit={create}>
	<MenuSelect name="kind" label="Tipo" value={newKind} options={KIND_OPTIONS} onpick={(v) => (newKind = v as NamedKind)} />
	<input
		bind:value={name}
		placeholder={t(NEW_PLACEHOLDER[newKind])}
		aria-label={t(NEW_PLACEHOLDER[newKind])}
		onkeydown={(e) => e.key === 'Escape' && ((name = ''), e.currentTarget.blur())}
		required
	/>
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

{#if totalAll > 0}
	<div class="toolbar">
		<SearchPill bind:value={query} placeholder="Filtrar tags…" />
		<div class="stats">
			{#each sections as s (s.key)}
				<span class="stat"><strong>{s.total}</strong> {t(s.label).toLocaleLowerCase()}</span>
			{/each}
		</div>
	</div>
{/if}

{#each visible as s (s.key)}
	<h3 class="section" title={t(s.hint)}>
		<Icon name={s.icon} size={15} />
		{t(s.label)}
		<span class="n">{needle ? `${s.entries.length}/${s.total}` : s.total}</span>
		<a class="manage" href={`/manage/${s.key}`}>
			<Icon name="sliders" size={14} />{t('Gerenciar')}
		</a>
	</h3>
	<div class="grid">
		{#each s.entries as e (e.id)}
			{@const idle = e.openCount === 0 && e.projectCount === 0}
			<article class="card" class:idle style:--tint={tintCss(e.color) ?? undefined}>
				<span class="tile" aria-hidden="true">
					<Icon name={s.icon} size={17} />
				</span>
				<div class="body">
					<a class="name" href={`/tags/${s.key}/${e.id}`}>{s.prefix}{e.name}</a>
					<p class="meta">
						{#if idle}
							<span>{e.doneCount ? `${e.doneCount} ${e.doneCount === 1 ? t('concluída') : t('concluídas')}` : t('Sem uso')}</span>
						{:else}
							<span>{e.openCount} {e.openCount === 1 ? t('ação aberta') : t('ações abertas')}</span>
							{#if e.overdueCount}<span class="late">{e.overdueCount} {e.overdueCount === 1 ? t('atrasada') : t('atrasadas')}</span>{/if}
							{#if e.projectCount}<span>{e.projectCount} {e.projectCount === 1 ? t('projeto') : t('projetos')}</span>{/if}
						{/if}
					</p>
				</div>
			</article>
		{/each}
	</div>
{:else}
	<div class="empty">
		<Icon name="tag" size={28} />
		<p>{needle ? t('Nenhuma tag corresponde ao filtro.') : t('Nenhuma tag ainda.')}</p>
	</div>
{/each}

<style>
	.subtitle {
		color: var(--muted);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.add input {
		flex: 1;
		min-width: 10rem;
		box-sizing: border-box;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add input:focus {
		border-bottom-color: var(--accent);
	}
	/* Seletor de tipo no mesmo idioma visual da fileira (molde do Kanban). */
	.add :global(.ms) {
		width: auto;
	}
	.add :global(.selbtn) {
		width: auto;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add :global(.selbtn:hover) {
		border-bottom-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem 1rem;
		margin: 1rem 0 0.2rem;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.stat {
		font-size: 0.82rem;
		padding: 0.2rem 0.65rem;
		border-radius: 1rem;
		background: var(--surface-2);
		color: var(--muted);
	}
	.stat strong {
		color: var(--text);
	}
	h3.section {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 1.4rem 0 0.6rem;
		font-size: 0.8rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.n {
		font-size: 0.75rem;
		padding: 0 0.45rem;
		border-radius: 1rem;
		background: var(--surface-2);
		letter-spacing: 0;
	}
	/* Atalho de gestão como botão ghost: mesma altura/proporção dos botões
	   de status das páginas de projeto/objetivo (fora do caixa alta do h3). */
	.manage {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		height: 1.85rem;
		padding: 0 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		font-size: 0.85rem;
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
		color: var(--muted);
		text-decoration: none;
	}
	.manage:hover {
		color: var(--text);
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.manage:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14.5rem, 1fr));
		gap: 0.5rem;
	}
	.card {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.7rem;
		padding: 0.6rem 0.8rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		transition: border-color 0.12s ease;
	}
	.card:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.card.idle {
		opacity: 0.7;
	}
	.tile {
		flex: none;
		width: 2.1rem;
		height: 2.1rem;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--tint, var(--muted)) 18%, var(--surface-2));
		color: var(--tint, var(--muted));
	}
	.body {
		min-width: 0;
	}
	.name {
		display: block;
		font-weight: 600;
		color: var(--text);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name:hover {
		text-decoration: underline;
	}
	.name::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 10px;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.6rem;
		margin: 0.1rem 0 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.late {
		color: var(--danger);
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
		padding: 2.5rem 1rem;
		color: var(--muted);
		text-align: center;
	}
	.error {
		color: var(--danger);
	}
</style>
