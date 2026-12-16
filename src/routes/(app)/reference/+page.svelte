<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import type { PageProps } from './$types';
	import { useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const t = useT();
	let title = $state('');
	let error = $state('');

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim()) return;
		error = (await postAction('capture', { title, kind: 'reference', state: 'someday' })) ?? '';
		if (!error) title = '';
	}
</script>

<svelte:head><title>{t('Referência')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="reference" size={24} />{t('Referência')}</h1>
<p class="subtitle">{t('Informações para consultar, sem ação associada. Use “Converter em ação” no menu do item.')}</p>

<form class="bar" onsubmit={add}>
	<input bind:value={title} placeholder={t('Nova referência…')} aria-label={t('Nova referência')} />
	<button type="submit">{t('Adicionar')}</button>
</form>
<form class="bar" method="GET">
	<input type="search" name="q" value={data.q} placeholder={t('Buscar nas referências')} aria-label={t('Buscar')} />
	<button type="submit" class="ghost">{t('Buscar')}</button>
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<ItemList
	items={data.items}
	today={data.today}
	projects={data.projects}
	areas={data.areas}
	contacts={data.contacts}
	tags={data.tags}
	showArea={data.filter.area == null}
	emptyText={t('Nenhuma referência.')}
/>

<style>
	.bar {
		display: flex;
		gap: 0.6rem;
		margin: 0.75rem 0;
	}
	/* Entrada sublinhada, como a entrada rápida e as buscas locais. */
	.bar input {
		flex: 1;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.bar input:focus {
		border-bottom-color: var(--accent);
		outline: none;
	}
	.error {
		color: var(--danger);
	}
</style>
